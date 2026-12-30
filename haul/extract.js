// Runs in the supplier page (MAIN world, after lib.js) and returns the product as plain data.
(async () => {
  const { fullUrl, fileKey, readTable, isSizeTable, sizeLines } = HAUL;
  const $ = (q, n = document) => n.querySelector(q), $$ = (q, n = document) => [...n.querySelectorAll(q)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) { const v = test(); if (v) return v; } return null; };
  const src = i => i.dataset?.src || i.getAttribute('data-lazy-src') || i.currentSrc || i.src;
  const ali = /aliexpress/.test(location.hostname);
  const images = [], had = new Set();
  const add = (url, kind, name = '') => { const u = fullUrl(url); if (u && !had.has(fileKey(u))) { had.add(fileKey(u)); images.push({ url: u, kind, name: name || '' }); } };

  let title, specs = [], blocks = [];
  const top = scrollY;
  const see = async (find, ready, ms) => { const el = await until(find, 2500); if (!el) return null; el.scrollIntoView({ block: 'start' }); return until(ready, ms); };

  if (ali) {
    await until(() => $('[data-pl="product-title"]')?.innerText && $('[class*="slider--img"] img'), 10000);
    title = ($('[data-pl="product-title"]')?.innerText || $('meta[property="og:title"]')?.content || '').replace(/\s+-\s+AliExpress.*$/i, '');
    $$('[class*="slider--img"] img').forEach(i => add(src(i), 'gallery'));
    if (!images.length) add($('meta[property="og:image"]')?.content, 'gallery');
    $$('[class*="sku-item--image"] img').forEach(i => add(src(i), 'colour', i.alt));
    $('#nav-specification button')?.click();
    const root = () => $$('#product-description, #product-description *').find(e => e.shadowRoot)?.shadowRoot;
    const filled = r => $('img', r) || [...r.children].some(e => !/STYLE|SCRIPT/.test(e.tagName) && e.innerText?.trim());
    // the description is fetched only once it is on screen
    const body = await see(() => $('#nav-description') || $('#product-description'),
      () => [root(), $('#product-description')].find(r => r && filled(r)), 7000);
    if (body) blocks = [...body.children].filter(e => !/STYLE|SCRIPT|LINK/.test(e.tagName));
    specs = $$('[class*="specification--prop"]').map(p => [$('[class*="specification--title"]', p)?.innerText, $('[class*="specification--desc"]', p)?.innerText]);
  } else {
    const p = window.detailData?.globalData?.product;
    title = p?.subject || $('h1')?.innerText || '';
    p?.mediaItems?.forEach(m => add(m.imageUrl?.big, 'gallery'));
    if (!images.length) $$('[data-testid="media-image"] img').forEach(i => add(src(i), 'gallery'));
    p?.sku?.skuAttrs?.forEach(a => a.values?.forEach(v => add(v.originImage || v.largeImage, 'colour', v.name)));
    specs = [...p?.productBasicProperties ?? [], ...p?.productOtherProperties ?? []].map(a => [a.attrName, a.attrValue]);
    const frame = () => $$('iframe[src*="descIframe"]').map(f => f.contentDocument?.body).find(b => b && (b.innerText.trim() || $('img', b)));
    const own = () => $$('.module-structure-description').filter(e => !$('.module-structure-description', e) && !/^\s*About this supplier/i.test(e.innerText) && ($('img', e) || e.innerText.length > 80));
    // The description is added only when the reader gets near it, sometimes in a frame that is swapped for another while it loads.
    // So scroll to it, then wait until its size has stopped changing.
    let last = '', same = 0;
    for (const end = Date.now() + 18000; Date.now() < end && same < 4; await wait(250)) {
      const f = $('iframe[src*="descIframe"]'), b = own()[0] || (f?.contentDocument?.readyState === 'complete' ? frame() : null);
      const size = b ? b.innerText.length + '/' + $$('img', b).length : '';
      same = size && size === last ? same + 1 : 0; last = size;
      if (f || b) (b?.isConnected && b.ownerDocument === document ? b : f)?.scrollIntoView({ block: 'start' });
      else if (scrollY + innerHeight >= document.documentElement.scrollHeight - 5) scrollTo(0, 0);
      else scrollBy({ top: 700, behavior: 'instant' });
    }
    blocks = own().length ? own() : [frame()].filter(Boolean);
  }
  scrollTo(0, top);

  const tables = blocks.flatMap(b => b.matches('table') ? [b] : $$('table', b));
  const size = tables.map(readTable).find(isSizeTable);
  let text = blocks.map(b => b.innerText || '').join('\n');
  tables.forEach(t => { if (isSizeTable(readTable(t))) text = text.replace(t.innerText.trim(), ''); });
  blocks.forEach(b => $$('img', b).forEach(i => add(src(i), 'description', i.alt)));
  const junk = /^(product descriptions from the supplier|report abuse|warning\/disclaimer|view more|description|this product has acquired the relevant.*)$/i;
  text = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => !junk.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  return {
    site: ali ? 'AliExpress' : 'Alibaba', url: location.origin + location.pathname, title: title.replace(/\s+/g, ' ').trim(),
    images, text, size: size || sizeLines(text),
    specs: [...new Map(specs.filter(([k, v]) => k?.trim() && v?.trim()).map(([k, v]) => [k.trim(), v.trim()]))],
  };
})();
