const $ = id => document.getElementById(id), { csv, fitTitle, folderName, sell, keeps, brands, tidyTitle, tidyText } = HAUL;
const SUPPLIER = /^https:\/\/([\w-]+\.)*(aliexpress\.(com|us)\/item\/|alibaba\.com\/product-detail\/)/;
// where Haul can fill a form, and each shop's own limits
const SHOPS = [
  { id: 'tiktok', name: 'TikTok', at: /^https:\/\/(seller-(uk|us)\.tiktok\.com|seller\.us\.tiktokshop\.com|([\w-]+\.)*tiktokglobalshop\.com)\//, title: 255, photos: 9 },
  { id: 'ebay', name: 'eBay', at: /^https:\/\/www\.ebay\.(co\.uk|com)\/lstng/, title: 80, photos: 24 },
  { id: 'etsy', name: 'Etsy', at: /^https:\/\/www\.etsy\.com\/.*listing-editor/, title: 140, photos: 20 },
];
const KINDS = { gallery: 'Gallery', colour: 'Options', description: 'Description' }, TEXT_MAX = 10000, PHOTO_START = 9, SAME = 3;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
let shop = null, P = null, kind = 'gallery', picking = false, tab = null, shownCount = 0, rules = {}; // rules: the seller's own fee, profit, postage and stock, kept between products
const num = v => Math.max(0, +String(v ?? '').replace(',', '.') || 0);

/* ---- figures, as on the dashboard ---- */
const DOT = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100' };
const dots = t => { const w = t.length * 6 - 1; return `<svg class="dots" aria-hidden="true" viewBox="0 0 ${w} 7">${[...t].map((ch, k) => [...DOT[ch]].map((on, i) => `<circle cx="${k * 6 + i % 5 + .5}" cy="${(i / 5 | 0) + .5}" r=".36" opacity="${on === '1' ? 1 : .1}"/>`).join('')).join('')}</svg>`; };
const rollCount = to => {
  const from = shownCount, t0 = performance.now(); shownCount = to; $('count').setAttribute('aria-label', to + ' photos chosen');
  (function step(now) { if (shownCount !== to) return; const k = calm.matches ? 1 : Math.min(1, Math.max(0, (now - t0) / 500)); $('count').innerHTML = dots(String(Math.round(from + (to - from) * (1 - (1 - k) ** 4))).padStart(2, '0')); if (k < 1) requestAnimationFrame(step); })(t0);
};
document.addEventListener('pointermove', e => { const c = e.target.closest?.('.glow'); if (!c || calm.matches) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5) * 46 + 'px'); c.style.setProperty('--my', ((e.clientY - r.top) / r.height - .5) * 34 + 'px'); }, { passive: true });

let toastTimer;
const say = (text, ms = 6000) => { const t = $('toast'); t.hidden = true; void t.offsetWidth; t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, ms); };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/* ---- product ---- */
const chosen = () => P.images.filter(i => i.n).sort((a, b) => a.n - b.n);
const renumber = () => chosen().forEach((i, k) => i.n = k + 1);
const keep = () => P && chrome.storage.local.set({ product: { ...P, images: P.images.map(({ url, kind, name, n, out }) => ({ url, kind, name, n, out })) } });
const cash = n => (P.money || '') + n.toFixed(2);
const small = url => /\.png$/i.test(url) ? url : url + '_220x220.jpg';

const drawTile = i => {
  const b = el('button', { className: 'tile' + (i.busy ? ' busy' : '') + (i.out ? ' out' : '') });
  const at = P.images.indexOf(i) + 1;
  b.append(el('img', { src: small(i.url), alt: '', loading: 'lazy', onerror() { this.onerror = null; this.src = i.url; } }));
  if (i.cutUrl) { b.append(el('img', { src: i.cutUrl, alt: '', className: 'done' + (i.fresh ? ' new' : '') })); i.fresh = false; }
  if (i.out) b.append(el('em', { textContent: 'Sold out' }));
  if (!picking && i.n) b.append(el('b', { textContent: i.n }));
  b.setAttribute('aria-label', picking ? `Use photo ${at} as the size chart` : `Photo ${at}${i.name ? ', ' + i.name : ''}${i.out ? ', sold out' : ''}${i.cutUrl ? ', background removed' : ''}`);
  if (!picking) b.setAttribute(i.out ? 'aria-disabled' : 'aria-pressed', i.out || !!i.n);
  b.onclick = () => {
    if (picking) { P.sizeUrl = i.url; i.n = 0; renumber(); picking = false; // the chart goes in its own box, not among the photos
      drawPhotos(); drawSize(); keep(); $('pick').focus(); return; }
    if (i.out) { say(`${i.name || 'This option'} is sold out, so it can't be chosen.`); return; }
    i.n = i.n ? 0 : chosen().length + 1; renumber(); drawPhotos(); keep();
    $('grid').children[P.images.filter(x => x.kind === kind).indexOf(i)]?.firstChild.focus();
  };
  return i.tile = b;
};
const drawPhotos = () => {
  const list = P.images.filter(i => i.kind === kind), can = list.filter(i => !i.out), n = chosen().length;
  document.body.classList.toggle('picking', picking);
  $('kinds').replaceChildren(...Object.entries(KINDS).filter(([k]) => P.images.some(i => i.kind === k)).map(([k, label]) => {
    const b = el('button', { onclick() { kind = k; drawPhotos(); $('kinds').querySelector('[aria-pressed=true]').focus(); } }, label, el('span', { textContent: P.images.filter(i => i.kind === k).length }));
    b.setAttribute('aria-pressed', k === kind); return b;
  }));
  $('hint').textContent = picking ? 'Click the photo that shows the size chart.' : n > (shop || SHOPS[0]).photos ? `${(shop || SHOPS[0]).name} takes ${(shop || SHOPS[0]).photos} photos. The first ${(shop || SHOPS[0]).photos} you chose will be sent.` : 'The first photo you choose becomes the main one.';
  $('grid').replaceChildren(...list.map(i => el('li', {}, drawTile(i))));
  $('all').textContent = can.length && can.every(i => i.n) ? 'Clear' : 'Choose all'; $('all').hidden = picking || !can.length;
  $('of').textContent = `of ${P.images.length} ${P.images.length === 1 ? 'photo' : 'photos'} chosen`; $('ruler').style.width = n / Math.max(1, P.images.length) * 100 + '%';
  if (n !== shownCount || !$('count').firstChild) rollCount(n);
  $('undo').hidden = !chosen().some(i => i.cutUrl); $('cut').disabled = !queue && !chosen().some(i => !i.cut);
  $('pick').textContent = picking ? 'Cancel' : P.size || P.sizeUrl ? 'Pick another' : 'Pick a photo'; $('pick').disabled = !P.images.length;
};
const drawSize = () => {
  const box = $('sizes');
  if (P.sizeUrl) box.replaceChildren(el('img', { src: P.sizeUrl, alt: 'Size chart photo' }));
  else if (P.size) box.replaceChildren(el('table', {}, ...P.size.map((r, y) => el('tr', {}, ...r.map(v => el(y ? 'td' : 'th', { textContent: v }))))));
  else box.replaceChildren(el('p', { className: 'soft', textContent: 'No size table on this page. Suppliers often put it in a photo. If you see one above, pick it.' }));
};
const drawStock = () => {
  const s = P.stock, box = $('options'); $('stock').hidden = !(s && (s.groups.length || s.soldOut)); if ($('stock').hidden) return;
  box.replaceChildren(...(s.soldOut ? [el('p', { className: 'soft', textContent: 'Everything on this page is sold out. Do not list it until the supplier restocks.' })] : []), ...s.groups.flatMap(g => [
    el('h3', { textContent: `${g.name}: ${g.values.filter(v => v.ok).length} of ${g.values.length}` }),
    el('ul', {}, ...[...g.values].sort((a, b) => b.ok - a.ok).map(v => el('li', { className: v.ok ? '' : 'out' }, v.name, ...(v.ok ? [] : [el('span', { className: 'sr', textContent: ', sold out' })]))))]));
};
const drawPrice = () => {
  const s = P.stock, d = P.delivery; document.querySelectorAll('.cur').forEach(o => o.textContent = P.money || '');
  if (!P.typed && s?.max) P.price = priceFor(s.max);
  for (const [id, v] of [['price', P.price], ['post', P.post], ['fee', rules.fee], ['profit', rules.profit], ['each', rules.each]]) if (document.activeElement !== $(id)) $(id).value = v ?? '';
  const when = d?.days ? `Arrives in about ${d.days[0] === d.days[1] ? d.days[0] : d.days.join(' to ')} days.` : d?.lead ? `The supplier needs about ${d.lead} days before posting.` : 'No delivery time shown.';
  $('cost').textContent = (s?.max ? `Supplier charges ${s.min === s.max ? cash(s.max) : `${cash(s.min)} to ${cash(s.max)}`}${P.tier ? ' ' + P.tier : ''}.` : 'No price found on this page. Type your own.') + (d ? ` ${d.cost === 0 ? 'Free postage.' : d.cost ? `Postage ${cash(d.cost)}.` : 'Postage not shown, so type it in.'} ${when}` : '');
  const left = s?.max && num(P.price) ? keeps(num(P.price), s.max, num(P.post), num(rules.fee)) : null, k = $('keep');
  k.hidden = left === null; k.classList.toggle('over', left !== null && left < .005);
  if (left !== null) k.textContent = left < -.004 ? `You would lose ${cash(-left)} on each sale.` : left < .005 ? 'You would make nothing at this price.' : `You keep ${cash(left)} on each sale, before tax${String(P.post ?? '').trim() ? '' : ' and postage'}${s.min !== s.max ? ', on the dearest option' : ''}.`;
};
const priceFor = cost => sell(cost, num(P.post), num(rules.fee), num(rules.profit)).toFixed(2);
const optionPrice = cost => P.typed || !cost ? num(P.price).toFixed(2) : priceFor(cost); // a price typed by hand is used for every option
const drawBrands = () => { const b = brands(P.title + '\n' + P.text); $('brands').hidden = !b.length; $('brands').textContent = `Brand names found: ${b.join(', ')}. Copies and unlicensed products can get your shop penalised. Take these out unless you may sell the brand, or the words only say what the item fits.`; };
const drawTidy = () => { $('tidy').textContent = P.before ? 'Undo tidy' : 'Tidy up'; };
const drawWatch = async () => {
  const list = await WATCH.all(), on = P && list.some(w => w.url === P.url); $('watching').hidden = !P && !list.length; $('recheck').hidden = !list.length;
  $('watch').hidden = !P || on;
  $('watchlist').replaceChildren(...list.map(w => {
    const news = WATCH.news(w);
    return el('li', {}, el('a', { href: w.url, target: '_blank', textContent: w.title }),
      ...(news.length ? news.map(t => el('p', { className: 'news', textContent: t })) : [el('p', { className: 'soft', textContent: w.failed ? 'Could not check it last time. Open it to see if the site wants a check or sign-in.' : 'No changes. Last checked ' + new Date(w.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })]),
      el('div', { className: 'acts' }, ...(news.length ? [el('button', { className: 'text', textContent: 'Got it', async onclick() { await WATCH.seen(w.url); drawWatch(); } })] : []), el('button', { className: 'text', textContent: 'Stop watching', ariaLabel: 'Stop watching ' + w.title, async onclick() { await WATCH.drop(w.url); drawWatch(); } })));
  }));
};
const count = () => { for (const [id, out, max] of [['title', 'tlen', (shop || SHOPS[0]).title], ['text', 'dlen', TEXT_MAX]]) { const n = $(id).value.length; $(out).textContent = `${n}/${max}`; $(out).classList.toggle('over', n > max); } drawBrands(); };
const show = () => {
  drawStock(); drawPrice(); drawTidy(); drawWatch();
  for (const id of ['figure', 'photos', 'money', 'words', 'chart', 'bar', 'source']) $(id).hidden = false;
  $('site').textContent = P.site; $('name').textContent = P.title || 'Untitled product'; $('source').href = P.url;
  $('title').value = P.title; $('text').value = P.text;
  if (!P.images.some(i => i.kind === kind)) kind = P.images[0]?.kind ?? 'gallery';
  drawPhotos(); drawSize(); count(); context();
};
for (const id of ['title', 'text']) $(id).oninput = e => { P[id] = e.target.value; if (id === 'title') $('name').textContent = P.title || 'Untitled product'; count(); keep(); };
$('price').oninput = e => { P.price = e.target.value.replace(',', '.').trim(); P.typed = !!P.price; drawPrice(); keep(); };
$('price').onblur = drawPrice;
for (const id of ['post', 'fee', 'profit', 'each']) $(id).oninput = e => {
  const v = e.target.value.trim(); if (id === 'post') P.post = v; if (id !== 'post' || P.delivery?.cost == null) rules[id] = v;
  if (id !== 'each') P.typed = false; // a new cost or profit means a new price
  drawPrice(); keep(); chrome.storage.local.set({ rules });
};
$('tidy').onclick = () => {
  if (P.before) { Object.assign(P, P.before); P.before = null; }
  else { const title = tidyTitle(P.title), text = tidyText(P.text); if (title === P.title && text === P.text) { say('Nothing to tidy here.'); return; } P.before = { title: P.title, text: P.text }; Object.assign(P, { title, text }); say('Tidied. Read it through before you list it.'); }
  $('title').value = P.title; $('text').value = P.text; $('name').textContent = P.title || 'Untitled product'; count(); drawTidy(); keep();
};
$('watch').onclick = async () => { await WATCH.add(P); drawWatch(); say('Haul will watch this product.'); };
$('recheck').onclick = () => busy('recheck', 'Checking…', async () => {
  const list = await WATCH.all(); let bad = 0;
  for (const w of list) { if (!await WATCH.check(w)) bad++; await drawWatch(); }
  const n = (await WATCH.all()).filter(w => WATCH.news(w).length).length;
  say([n ? `${n} of ${list.length} changed.` : 'No changes.', bad && `${bad} could not be checked.`].filter(Boolean).join(' '));
});
chrome.storage.onChanged.addListener(c => c.watch && drawWatch());
$('all').onclick = () => { const list = P.images.filter(i => i.kind === kind && !i.out), off = list.every(i => i.n); let n = chosen().length; list.forEach(i => i.n = off ? 0 : i.n || ++n); renumber(); drawPhotos(); keep(); };
$('pick').onclick = () => { picking = !picking; drawPhotos(); if (picking) $('photos').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); };

/* ---- which page is in front ---- */
const context = async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url || '', on = SUPPLIER.test(url), same = P && url.startsWith(P.url);
  $('grab').disabled = !on; $('grab').hidden = !!P && !on; $('grab').textContent = same ? 'Get it again' : 'Get this product'; $('grab').className = same ? 'text' : 'solid';
  const was = shop; shop = SHOPS.find(s => s.at.test(url)) || null;
  $('fill').disabled = !shop; $('fill').textContent = `Fill ${shop?.name ?? 'shop'} form`; $('fill').title = shop ? '' : 'Open the new listing page on TikTok Shop, eBay or Etsy first';
  if (P && shop !== was) { drawPhotos(); count(); }
};
chrome.tabs.onActivated.addListener(context); chrome.tabs.onUpdated.addListener((id, c) => { if (c.url || c.status === 'complete') context(); });

// Suppliers often upload an option's photo twice under different names, so gallery photos are matched to options by how they look.
const look = async url => {
  const b = await createImageBitmap(await fetch(small(url)).then(r => r.blob())), x = new OffscreenCanvas(16, 16).getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, 16, 16); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, 16, 16);
  return x.getImageData(0, 0, 16, 16).data;
};
const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / (a.length * .75); // the alpha quarter is always equal
const matchOptions = async r => {
  const values = r.stock.groups.flatMap(g => g.values).filter(v => v.image); if (!values.some(v => !v.ok)) return;
  const seen = await Promise.all(values.map(async v => ({ v, px: await look(v.image).catch(() => null) })));
  await Promise.all(r.images.filter(i => i.kind === 'gallery' && !i.out && !i.option).map(async i => {
    const px = await look(i.url).catch(() => null); if (!px) return;
    const [near] = seen.filter(s => s.px).map(s => ({ v: s.v, d: apart(px, s.px) })).sort((a, b) => a.d - b.d);
    if (near?.d < SAME && !near.v.ok) { i.out = true; i.name = near.v.name; }
  }));
};

$('grab').onclick = async () => {
  $('grab').disabled = true; $('grab').textContent = 'Reading the page…';
  try {
    let r; // AliExpress reloads itself on a first visit, which cuts a reading off, so try again once the page settles
    for (let go = 0; go < 3 && !(r?.title && r.images.length); go++) {
      if (go) await new Promise(ok => setTimeout(ok, 2500));
      r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', files: ['lib.js', 'extract.js'] }).then(x => x[0]?.result, () => null);
    }
    if (!r?.title && !r?.images.length) throw new Error('empty');
    stop(); P?.images.forEach(i => i.cutUrl && URL.revokeObjectURL(i.cutUrl));
    const specs = r.specs.map(([k, v]) => `${k[0].toUpperCase() + k.slice(1)}: ${v}`).join('\n');
    await matchOptions(r);
    // the first photos, then every option in stock, then the rest, never a sold-out one
    const ready = r.images.filter(i => !i.out && i.kind !== 'description'), opts = ready.filter(i => i.option), firsts = ready.filter(i => !i.option);
    const pick = new Set([...firsts.slice(0, PHOTO_START - Math.min(opts.length, 4)), ...opts, ...firsts].slice(0, PHOTO_START));
    let n = 0;
    P = { ...r, sizeUrl: null, price: '', typed: false, before: null, post: r.delivery.cost ?? rules.post ?? '', text: [r.text, r.stock.lines.length && 'Available options\n' + r.stock.lines.join('\n'), specs && 'Specifications\n' + specs].filter(Boolean).join('\n\n'), images: r.images.map(i => ({ ...i, n: pick.has(i) ? ++n : 0 })) };
    kind = 'gallery'; picking = false; show(); keep();
    const out = r.stock.groups.flatMap(g => g.values).filter(v => !v.ok).length;
    if (r.stock.soldOut) say('This product is completely sold out.', 10000); else if (out) say(`${out} sold-out ${out === 1 ? 'option was' : 'options were'} left out.`);
  } catch { say('Could not read this product. If the site shows a check or sign-in, finish it, reload the page and try again.'); context(); }
};

/* ---- background removal ---- */
let worker, queue = null;
const finish = () => { if (!queue) return; queue.forEach(i => i.busy = false); queue = null; $('work').hidden = true; $('cut').textContent = 'Remove backgrounds'; };
const stop = () => { if (!queue) return; worker?.terminate(); worker = null; finish(); }; // a finished queue keeps the worker, so the next one starts fast
const original = async i => i.blob ??= await fetch(i.url, { headers: { Accept: 'image/jpeg,image/png' } }).then(r => { if (!r.ok) throw new Error('The supplier did not send photo ' + (P.images.indexOf(i) + 1) + '.'); return r.blob(); });
const cutOne = blob => new Promise((ok, no) => { worker ??= new Worker('cut.js', { type: 'module' }); worker.onmessage = ({ data }) => data.error ? no(new Error(data.error)) : ok(data.empty ? null : data.blob); worker.onerror = e => no(new Error(e.message || 'Background removal could not start.')); worker.postMessage({ blob }); });
$('cut').onclick = async () => {
  if (queue) { stop(); drawPhotos(); return; }
  const mine = queue = chosen().filter(i => !i.cut); let missed = 0; $('cut').textContent = 'Stop'; $('work').hidden = false; $('workbar').style.width = 0;
  try {
    for (const [k, i] of mine.entries()) {
      $('worktext').textContent = `Removing background ${k + 1} of ${mine.length}` + (worker ? '' : '. The first one takes a minute or two while the tool starts.'); $('workbar').style.width = (k + .5) / mine.length * 100 + '%';
      i.busy = true; i.tile?.classList.add('busy');
      const blob = await cutOne(await original(i));
      if (queue !== mine) return;
      if (!blob) { missed++; i.busy = false; drawPhotos(); continue; }
      Object.assign(i, { cut: blob, cutUrl: URL.createObjectURL(blob), busy: false, fresh: true }); drawPhotos(); $('workbar').style.width = (k + 1) / mine.length * 100 + '%';
    }
    finish(); const n = mine.length - missed;
    say([n && `${n} ${n === 1 ? 'background' : 'backgrounds'} removed. Check the edges before you list ${n === 1 ? 'it' : 'them'}.`, missed && `No clear product in ${missed} ${missed === 1 ? 'photo, so it was' : 'photos, so they were'} left as ${missed === 1 ? 'it was' : 'they were'}.`].filter(Boolean).join('\n'), 10000);
  } catch (e) { if (queue === mine) { stop(); say(e.message, 10000); } }
  drawPhotos();
};
$('undo').onclick = () => { chosen().forEach(i => { if (i.cutUrl) URL.revokeObjectURL(i.cutUrl); i.cut = i.cutUrl = null; }); drawPhotos(); };

/* ---- files out ---- */
const jpeg = async blob => { // TikTok wants JPG or PNG, at least 600px on each side
  const b = await createImageBitmap(blob), k = Math.max(Math.min(1, 2000 / Math.max(b.width, b.height)), 600 / Math.min(b.width, b.height)), c = new OffscreenCanvas(Math.round(b.width * k), Math.round(b.height * k)), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: 'image/jpeg', quality: .92 });
};
const tableImage = async rows => {
  await document.fonts.load('600 26px Geist');
  const x = new OffscreenCanvas(1, 1).getContext('2d'), font = y => `${y ? 400 : 600} 26px Geist, sans-serif`, H = 64;
  const w = rows[0].map((_, c) => Math.max(110, ...rows.map((r, y) => { x.font = font(y); return x.measureText(r[c] ?? '').width + 44; })));
  x.canvas.width = Math.max(600, w.reduce((a, b) => a + b, 40)); x.canvas.height = Math.max(600, rows.length * H + 60);
  x.fillStyle = '#fff'; x.fillRect(0, 0, x.canvas.width, x.canvas.height); x.textBaseline = 'middle';
  rows.forEach((r, y) => { const top = 30 + y * H; if (!y) { x.fillStyle = '#eee'; x.fillRect(20, top, x.canvas.width - 40, H); } x.fillStyle = '#ccc'; x.fillRect(20, top + H - 1, x.canvas.width - 40, 1); x.fillStyle = '#111'; x.font = font(y); let at = 42; r.forEach((v, c) => { x.fillText(v, at, top + H / 2); at += w[c]; }); });
  return x.canvas.convertToBlob({ type: 'image/jpeg', quality: .95 });
};
const sizeImage = async () => P.sizeUrl ? jpeg(await original(P.images.find(i => i.url === P.sizeUrl))) : P.size ? tableImage(P.size) : null;
const ext = blob => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' })[blob.type] || 'jpg';
const busy = async (id, label, job) => { const b = $(id), was = b.textContent; b.disabled = true; b.textContent = label; try { await job(); } catch (e) { say(e.message || 'That did not work. Try again.', 10000); } b.textContent = was; b.disabled = false; context(); };

$('save').onclick = () => busy('save', 'Saving…', async () => {
  const dir = 'Haul/' + folderName(P.title) + '/', out = [];
  for (const i of chosen()) { const b = i.cut || await original(i); out.push([String(i.n).padStart(2, '0') + '.' + ext(b), b]); }
  out.push(['listing.txt', new Blob([`${P.title}\n${P.price ? `Price: ${P.money || ''}${P.price}\n` : ''}\n${P.text}\n\nSource: ${P.url}\n`], { type: 'text/plain' })]);
  if (P.size) out.push(['size-chart.csv', new Blob(['\ufeff' + csv(P.size)], { type: 'text/csv' })]);
  if (P.stock?.rows) out.push(['in-stock-options.csv', new Blob(['\ufeff' + csv(P.stock.rows.map((r, y) => [...r, y ? optionPrice(+r.at(-1)) : 'Your price']))], { type: 'text/csv' })]);
  const s = await sizeImage(); if (s) out.push(['size-chart.jpg', s]);
  for (const [name, blob] of out) { const url = URL.createObjectURL(blob); await chrome.downloads.download({ url, filename: dir + name, conflictAction: 'uniquify' }); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  say(`Saved ${out.length} files in Downloads/${dir.slice(0, -1)}`);
});

const pack = async (blob, name) => ({ name, type: blob.type, b64: await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); }) });
$('fill').onclick = () => busy('fill', 'Filling…', async () => {
  const home = /seller-uk|ebay\.co\.uk/.test(tab.url) ? '£' : /seller-us|seller\.us|ebay\.com/.test(tab.url) ? '$' : '', clash = !!P.price && !!home && !!P.money && !P.money.endsWith(home);
  const price = !clash && +P.price > 0 ? (+P.price).toFixed(2) : '';
  const to = shop, target = { tabId: tab.id }, photos = [], own = to.id === 'tiktok'; // only TikTok has its own size chart box
  const s = own || P.sizeUrl ? await sizeImage() : null, room = to.photos - (s && !own ? 1 : 0);
  for (const i of chosen().slice(0, room)) photos.push(await pack(await jpeg(i.cut || await original(i)), `photo-${i.n}.jpg`));
  if (s && !own) photos.push(await pack(s, 'size-chart.jpg'));
  // TikTok's own table of colours and sizes. The other shops keep theirs in a separate window.
  const s1 = P.stock, groups = own && s1?.combos?.length && !s1.soldOut ? s1.groups.slice(0, 3) : [];
  const options = groups.length ? { groups: [], rows: s1.combos.filter(c => c.names.every((n, k) => s1.groups[k].values.some(v => v.ok && v.name === n))).map(c => ({ names: c.names.slice(0, 3), price: clash ? '' : optionPrice(c.price), stock: !c.ok ? '0' : num(rules.each) ? String(Math.min(Math.floor(num(rules.each)), c.qty ?? Infinity)) : '' })) } : null;
  const pictured = groups.findIndex(g => g.values.some(v => v.image));
  for (const [k, g] of groups.entries()) {
    const values = []; for (const v of g.values.filter(v => v.ok)) { const i = P.images.find(i => i.url === v.image); values.push({ name: v.name, photo: k === pictured && v.image ? await pack(await jpeg(i?.cut || await original(i ?? { url: v.image })), 'option.jpg').catch(() => null) : null }); }
    options.groups.push({ name: g.name, values });
  }
  const title = fitTitle(P.title, to.title), text = P.text + (!own && P.size && !P.sizeUrl ? '\n\nSize chart\n' + P.size.map(r => r.join(' | ')).join('\n') : '');
  await chrome.scripting.executeScript({ target, files: ['fill.js'] });
  const [{ result: r }] = await chrome.scripting.executeScript({ target, func: d => haulFill(d), args: [{ shop: to.id, title, text: text.slice(0, TEXT_MAX), photos, size: own && s ? await pack(s, 'size-chart.jpg') : null, price, options, stock: num(rules.each) ? String(Math.floor(num(rules.each))) : '' }] });
  if (!own && P.stock?.groups.length) r.left.push(`Colours and sizes: ${to.name} adds these in a separate window, so add them yourself. Save to computer gives you the list with prices`);
  const named = brands(P.title + '\n' + P.text); if (named.length) r.left.push('Brand names in the text: ' + named.join(', '));
  if (r.done.includes('Title') && P.stock?.max && !(await WATCH.all()).some(w => w.url === P.url)) { await WATCH.add(P); r.left.push('Haul will now watch this product for stock and price changes'); }
  if (clash) r.left.push(`Price: ${to.name} here uses ${home} but the supplier price is in ${P.money}, so type the price yourself`);
  if (title !== P.title && r.done.includes('Title')) r.left.unshift(`Title: shortened to fit ${to.name}'s ${to.title} characters`);
  say([r.done.length ? 'Filled: ' + r.done.join(', ') : 'Nothing was filled.', ...r.left, r.done.length && 'Check everything, then publish it yourself.'].filter(Boolean).join('\n'), 20000);
});

/* ---- start ---- */
chrome.storage.local.get(['product', 'rules']).then(({ product, rules: mine }) => { rules = mine ?? {}; drawWatch(); if (product) { P = product; show(); } else context(); });
