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
    return { groups: real, soldOut: combos.length > 0 && !live.length, min: prices.length ? Math.min(...prices) : null, max: prices.length ? Math.max(...prices) : null, lines, rows: real.length && rows.length ? [[...real.map(g => g.name), 'Supplier price'], ...rows] : null };
  };
  // Shops cut titles at different lengths, so shorten at a word instead of mid-word
  const fitTitle = (title, max) => title.length <= max ? title : title.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:&-]+$/, '');
  const folderName = title => title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60).trim() || 'Product';

  return { fullUrl, fileKey, readTable, isSizeTable, sizeLines, csv, fitTitle, stockOf, folderName };
})();
