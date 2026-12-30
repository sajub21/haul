// Shared by the side panel, the supplier pages and the test. No page access here beyond the element passed in.
globalThis.HAUL = (() => {
  const SIZE = /\b(size|bust|chest|waist|hips?|shoulder|sleeve|inseam|insole|foot length)\b|尺码/i;
  const MEASURE = /(bust|chest|waist|hips?|shoulder|sleeve|inseam|insole|foot length|length)\s*[:：-]?\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*(?:cm|in(?:ch(?:es)?)?|")?)/gi;

  // Supplier images carry a resize suffix after the real file name: abc.jpg_220x220q75.jpg_.avif
  const fullUrl = src => {
    if (!src || /^(data|blob):/.test(src)) return null;
    let u; try { u = new URL(src, 'https://s.alicdn.com'); } catch { return null; }
    if (!/(^|\.)(alicdn\.com|aliexpress-media\.com)$/.test(u.hostname)) return null;
    if (/imgextra|-tps-|\/\d+x\d+\.\w+/.test(u.pathname)) return null; // site icons and banners
    const file = u.pathname.match(/^.*?\.(?:jpe?g|png|webp)/i);
    return file && 'https://' + u.host + file[0];
  };
  const fileKey = url => url.split('/').pop();

  const readTable = table => {
    const grid = [], trs = [...table.rows];
    trs.forEach((tr, r) => {
      grid[r] ??= [];
      let c = 0;
      for (const cell of tr.cells) {
        while (grid[r][c] !== undefined) c++;
        const text = (cell.innerText ?? cell.textContent).replace(/\s+/g, ' ').trim();
        for (let y = 0; y < (cell.rowSpan || 1) && r + y < trs.length; y++)
          for (let x = 0; x < (cell.colSpan || 1); x++) (grid[r + y] ??= [])[c + x] = text;
        c += cell.colSpan || 1;
      }
    });
    return grid.map(row => Array.from(row, v => v ?? '')).filter(row => row.some(Boolean));
  };
  const isSizeTable = rows => rows.length > 1 && rows[0].length > 1
    && SIZE.test([...rows[0], ...rows.map(r => r[0])].join(' '))
    && rows.slice(1).flat().filter(v => /\d/.test(v)).length > 1;

  // "M: Bust 88cm, Waist 70cm" written as lines instead of a table
  const sizeLines = text => {
    const found = [];
    for (const line of text.split('\n')) {
      const size = line.match(/^\W*(?:size\s*[:：]?\s*)?(x{0,4}[sl]|m|[2-6]xl|one size|\d{2})\b/i);
      const parts = size && [...line.matchAll(MEASURE)];
      if (parts?.length) found.push([size[1].toUpperCase(), parts.map(p => [p[1].toLowerCase(), p[2].trim()])]);
    }
    if (found.length < 2) return null;
    const heads = [...new Set(found.flatMap(([, p]) => p.map(x => x[0])))];
    return [['Size', ...heads.map(h => h[0].toUpperCase() + h.slice(1))],
      ...found.map(([s, p]) => [s, ...heads.map(h => p.find(x => x[0] === h)?.[1] ?? '')])];
  };

  const csv = rows => rows.map(r => r.map(v => {
    if (/^[=+@]|^-(?!\s*\d)/.test(v)) v = "'" + v; // supplier text must not run as a spreadsheet formula
    return /[",\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
  }).join(',')).join('\r\n');
  // Stock belongs to a combination (black in size 38), so an option is in stock if any combination using it can be bought.
  // groups: [{ id, name, values: [{ id, name, image }] }], combos: [{ pick: { groupId: valueId }, ok, price }]
  const stockOf = (groups, combos) => {
    const live = combos.filter(c => c.ok), uses = (c, g, v) => String(c.pick[g.id]) === String(v.id);
    groups = groups.map(g => ({ ...g, values: g.values.map(v => ({ ...v, ok: !combos.length || live.some(c => uses(c, g, v)) })) }));
    const prices = (live.length ? live : combos).map(c => c.price).filter(n => n > 0), real = groups.filter(g => g.values.length > 1 && !/ships? from/i.test(g.name));
    const names = (g, test) => g.values.filter(test).map(v => v.name).join(', '), lines = [];
    const [a, b] = real;
    // say which sizes go with which colour only when they differ
    const each = b && !real[2] ? a.values.filter(v => v.ok).map(v => [v.name, names(b, w => live.some(c => uses(c, a, v) && uses(c, b, w)))]) : [];
    if (combos.length && new Set(each.map(e => e[1])).size > 1) { lines.push(`${b.name} by ${a.name.toLowerCase()}`); each.forEach(e => lines.push(e.join(': '))); }
    else real.forEach(g => names(g, v => v.ok) && lines.push(`${g.name}: ${names(g, v => v.ok)}`));
    const rows = live.map(c => [...real.map(g => g.values.find(v => uses(c, g, v))?.name ?? ''), c.price ? String(c.price) : '']);
    // every pairing a shop's own table would show, with the names in the same order as the groups
    const all = real.length ? combos.map(c => ({ names: real.map(g => g.values.find(v => uses(c, g, v))?.name ?? ''), ok: c.ok, price: c.price, qty: c.qty ?? null })) : [];
    return { combos: all, groups: real, soldOut: combos.length > 0 && !live.length, min: prices.length ? Math.min(...prices) : null, max: prices.length ? Math.max(...prices) : null, lines, rows: real.length && rows.length ? [[...real.map(g => g.name), 'Supplier price'], ...rows] : null };
  };
  // Shops cut titles at different lengths, so shorten at a word instead of mid-word
  const fitTitle = (title, max) => title.length <= max ? title : title.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:&-]+$/, '');

  // The shop's fee is a share of the selling price, so it is divided out instead of added on. Rounded up to a whole penny.
  const sell = (cost, post, fee, profit) => Math.ceil((cost + post + profit) / (1 - Math.min(fee, 90) / 100) * 100 - 1e-6) / 100;
  const keeps = (price, cost, post, fee) => price * (1 - Math.min(fee, 90) / 100) - cost - post;

  // "Free shipping over £8.00 / Estimated Delivery: Jan 28 - Feb 04"
  const delivery = (text, price, now = new Date()) => {
    text = text.normalize('NFKC');
    const amount = s => s ? +s.replace(/,/g, '') : null, over = amount(text.match(/free shipping (?:over|on orders over)\D*([\d.,]*\d)/i)?.[1]);
    const cost = over !== null ? (price >= over ? 0 : null) : /free shipping/i.test(text) ? 0 : amount(text.match(/shipping(?: fee)?\s*:?\s*[^\d\s]{0,4}\s*([\d.,]*\d)/i)?.[1]);
    const d = text.match(/[Dd]elivery\D*?([A-Z][a-z]{2})\w* (\d{1,2})(?:\s*-\s*(?:([A-Z][a-z]{2})\w* )?(\d{1,2}))?/);
    const days = (month, day) => {
      const at = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(month) / 3, today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return Math.round((new Date(now.getFullYear() + (at < now.getMonth() ? 1 : 0), at, day) - today) / 864e5);
    };
    return { cost, days: d ? [days(d[1], +d[2]), days(d[3] || d[1], +(d[4] || d[2]))] : null };
  };

  // shortcut: a fixed list of names often copied or licensed, leaving out ones that are also everyday words (Gap, Coach, Guess); use a trademark register if that is not enough
  const BRANDS = 'Nike,Adidas,Air Jordan,Jordans,Puma,Reebok,New Balance,Under Armour,Lululemon,Gymshark,North Face,Patagonia,Columbia Sportswear,Carhartt,Stussy,Off-White,Balenciaga,Gucci,Louis Vuitton,LV Monogram,Chanel,Prada,Dior,Hermes,Hermès,Burberry,Versace,Fendi,Givenchy,Valentino Garavani,Yves Saint Laurent,YSL,Moncler,Canada Goose,Stone Island,Ralph Lauren,Tommy Hilfiger,Calvin Klein,Lacoste,Hugo Boss,Armani,Michael Kors,Kate Spade,Tory Burch,Skims,Birkenstock,Crocs,UGG,Uggs,Timberland,Dr Martens,Doc Martens,Converse All Star,Yeezy,Levis,Levi\'s,Zara,Shein,Rolex,Omega Seamaster,Cartier,Casio,G-Shock,Swarovski,Pandora,Tiffany,Ray-Ban,Rayban,Oakley,Disney,Mickey Mouse,Minnie Mouse,Frozen Elsa,Marvel,Spiderman,Spider-Man,Avengers,Batman,Superman,Star Wars,Harry Potter,Hogwarts,Hello Kitty,Sanrio,Kuromi,My Melody,Cinnamoroll,Pokemon,Pokémon,Pikachu,Nintendo,Super Mario,Zelda,Minecraft,Fortnite,Roblox,Sonic the Hedgehog,Peppa Pig,Paw Patrol,Bluey,Cocomelon,Barbie,Hot Wheels,Lego,Labubu,Pop Mart,Jellycat,Squishmallow,Squishmallows,Naruto,One Piece Luffy,Dragon Ball,Demon Slayer,Jujutsu Kaisen,Studio Ghibli,Totoro,Snoopy,Winnie the Pooh,Stitch Disney,iPhone,iPad,AirPods,MagSafe,Apple Watch,Samsung,Galaxy Buds,PlayStation,Xbox,Dyson,Stanley Cup,Stanley Tumbler,Hydro Flask,Tupperware,Yeti,Bose,JBL,Beats by Dre,Sony,GoPro,Fitbit,Garmin,Tesla,BMW,Mercedes,Audi,Ferrari,Lamborghini,Porsche,Coca-Cola,Coca Cola,Pepsi,Starbucks,Red Bull,MAC Cosmetics,Kylie Cosmetics,Fenty,Charlotte Tilbury,Rare Beauty,Manchester United,Liverpool FC,Arsenal FC,Chelsea FC,Real Madrid,FC Barcelona,NBA,NFL,FIFA,Taylor Swift,BTS'.split(',');
  const BRAND = new RegExp('(?<![\\p{L}\\d])(' + [...BRANDS].sort((a, b) => b.length - a.length).map(b => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')(?![\\p{L}\\d])', 'giu');
  const brands = text => [...new Map([...text.replace(/’/g, "'").matchAll(BRAND)].map(m => [m[1].toLowerCase(), m[1]])).values()];

  // Supplier titles repeat words and carry trade talk that means nothing to a buyer
  const TRADE = /\b(?:(?:19|20)\d\d(?:\s*[-/]\s*(?:19|20)?\d\d)?(?=\s+(?:new|spring|summer|autumn|fall|winter|hot|fashion|style)\b)|new arrivals?|hot (?:sale|selling)|best ?sell(?:er|ing)|wholesale|drop ?shipping|free shipping|factory (?:price|direct|outlet)|direct sales?|high quality|top quality|good quality|low moq|moq|oem|odm|custom(?:ized)? logo|ready to ship|in stock|cross[- ]border)\b/gi;
  const tidyTitle = title => {
    const had = {}, root = w => w.toLowerCase().replace(/[^\p{L}\d]/gu, '').replace(/(?<=\p{L}{3})(?:es|s)$/u, '');
    const words = title.replace(TRADE, ' ').split(/\s+/).filter(w => { const r = root(w); if (!r) return false; if (r.length < 4 || /\d/.test(r)) return true; return (had[r] = (had[r] || 0) + 1) < 3; }); // twice is often two real phrases, like "mid-calf boots" and "snow boots"
    return fitTitle(words.join(' ').replace(/^(?:new|hot)\s+/i, '').replace(/\s+([,.])/g, '$1').replace(/[\s,;:&-]+$/, ''), 100) || title;
  };
  const NOISE = /\b(wholesale|drop ?shipp\w*|moq|minimum order|oem|odm|factory|our (?:company|store|shop)|aliexpress|alibaba|contact us|five[- ]star|5[- ]star|(?:leave|positive|negative) feedback|trade assurance|sample order|lead time|bulk order|customi[sz]ed logo)\b/i;
  const BLANK = /^[^:]{2,40}:\s*(?:none|null|no|n\/a|other|noenname_null|yes)$/i;
  const tidyText = text => {
    const had = new Set();
    return text.split('\n').map(l => l.replace(/^\s*[•●★☆✔✅◆■►➤*]+\s*/, '• ').trim()).filter(l => {
      if (!l) return true;
      const k = l.toLowerCase(); if (NOISE.test(l) || BLANK.test(l) || (k.length > 12 && had.has(k))) return false;
      had.add(k); return true;
    }).join('\n').replace(/\n{3,}/g, '\n\n').trim() || text;
  };

  // What a watched product looked like, small enough to keep for each one
  const snapshot = r => ({ money: r.money, max: r.stock.max, soldOut: r.stock.soldOut, live: r.stock.combos.filter(c => c.ok).map(c => c.names.join(' / ')) });
  const changes = (was, now) => {
    if (now.soldOut) return was.soldOut ? [] : ['Completely sold out'];
    const some = (list, what) => list.length ? [`${what}: ${list.slice(0, 3).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`] : [];
    const out = was.soldOut ? ['Back in stock'] : [...some(was.live.filter(n => !now.live.includes(n)), 'Sold out'), ...some(now.live.filter(n => !was.live.includes(n)), 'Back in stock')];
    // coupons move AliExpress prices by a few pence all day, so small steps are ignored
    if (was.max && now.max && was.money === now.money && Math.abs(now.max / was.max - 1) >= .03) out.push(`Price ${now.max > was.max ? 'up' : 'down'} from ${was.money}${was.max.toFixed(2)} to ${now.money}${now.max.toFixed(2)}`);
    return out;
  };
  const folderName = title => title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60).trim() || 'Product';

  return { fullUrl, fileKey, readTable, isSizeTable, sizeLines, csv, fitTitle, stockOf, folderName, sell, keeps, delivery, brands, tidyTitle, tidyText, snapshot, changes };
})();
