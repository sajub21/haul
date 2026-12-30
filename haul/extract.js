// Runs in the supplier page (MAIN world, after lib.js) and returns the product as plain data.
(async () => {
  const { fullUrl, fileKey, readTable, isSizeTable, sizeLines, stockOf, delivery } = HAUL;
  const quick = globalThis.HAUL_QUICK; delete globalThis.HAUL_QUICK; // a stock check needs no photos or description
  const $ = (q, n = document) => n.querySelector(q), $$ = (q, n = document) => [...n.querySelectorAll(q)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) { const v = test(); if (v) return v; } return null; };
  const src = i => i.dataset?.src || i.getAttribute('data-lazy-src') || i.currentSrc || i.src;
  const ali = /aliexpress/.test(location.hostname);
  const images = [], had = new Set();
  const add = (url, kind, name = '') => { const u = fullUrl(url); if (u && !had.has(fileKey(u))) { had.add(fileKey(u)); images.push({ url: u, kind, name: name || '' }); } };

  let title, specs = [], blocks = [], groups = [], combos = [], money = '', sizes = null, tier = '', post = '', lead = null;
  const top = scrollY;
  const see = async (find, ready, ms) => { const el = await until(find, 2500); if (!el) return null; el.scrollIntoView({ block: 'start' }); return until(ready, ms); };

  if (ali) {
    await until(() => $('[data-pl="product-title"]')?.innerText && $('[class*="slider--img"] img'), 10000);
    title = ($('[data-pl="product-title"]')?.innerText || $('meta[property="og:title"]')?.content || '').replace(/\s+-\s+AliExpress.*$/i, '');
    $$('[class*="slider--img"] img').forEach(i => add(src(i), 'gallery'));
    if (!images.length) add($('meta[property="og:image"]')?.content, 'gallery');
    // AliExpress keeps every combination's stock, price and measurements in the page. The dashed boxes only show it for the option chosen now.
    const sku = (() => {
      const n = $('[class*="sku-item--property"]'), k = n && Object.keys(n).find(k => k.startsWith('__react'));
      for (let f = k && n[k]; f; f = f.return) if (f.memoizedProps?.skuInstance?.data?.info) return f.memoizedProps.skuInstance.data;
    })();
    if (sku) {
      groups = Object.values(sku).filter(g => g?.name && Array.isArray(g.ids)).map(g => ({ id: g.id, name: g.name, values: g.ids.filter(id => g[id]).map(id => ({ id, name: g[id].name, image: fullUrl(g[id].data?.skuPropertyImagePath) })) }));
      const order = (Object.values(sku.info)[0]?.skuAttr || '').split(';').map(x => x.split(':')[0]);
      groups.sort((x, y) => order.indexOf(String(x.id)) - order.indexOf(String(y.id)));
      combos = Object.values(sku.info).map(c => {
        const [shownAs, whole, part] = (c.skuCurrentPriceLocal || '').normalize('NFKC').split('|'); // "£1,025.79|1025|79"
        money ||= (shownAs || '').replace(/[\d.,\s]/g, '');
        return { pick: Object.fromEntries((c.skuAttr || '').split(';').map(x => x.split('#')[0].split(':'))), ok: !!c.salable && c.skuStock !== 0, qty: c.skuStock ?? null, price: whole ? +(whole.replace(/\D/g, '') + '.' + (part || '0')) : null };
      });
      const measured = groups.flatMap(g => g.values).map(v => [v, Object.values(sku).map(g => g?.[v.id]?.data?.propertySizeChartInfo).find(x => x?.length)]).filter(x => x[1]);
      if (measured.length) { const heads = [...new Set(measured.flatMap(([, m]) => m.map(x => x.name)))]; sizes = [['Size', ...heads], ...measured.map(([v, m]) => [v.name, ...heads.map(h => m.find(x => x.name === h)?.value ?? '')])]; }
    } else {
      groups = $$('[class*="sku-item--property"]').map((g, k) => ({ id: k, name: $('[class*="sku-item--title"]', g)?.innerText.split(/[:\n]/)[0] || 'Option', values: $$('[data-sku-col]', g).map((e, i) => ({ id: i, name: e.title || $('img', e)?.alt || e.innerText, image: fullUrl($('img', e) && src($('img', e))), dashed: /soldOut/i.test(e.className) })) }));
      const now = ($('[class*="price-default--current"]')?.innerText || '').normalize('NFKC'), n = parseFloat(now.replace(/[^\d.]/g, '')); money = now.replace(/[\d.,\s]/g, '');
      if (n) combos = groups.length ? groups.flatMap(g => g.values.map(v => ({ pick: { [g.id]: v.id }, ok: !v.dashed, price: n }))) : [{ pick: {}, ok: true, price: n }];
    }
    groups.forEach(g => g.values.forEach(v => add(v.image, 'colour', v.name)));
    $$('[class*="sku-item--image"] img').forEach(i => add(src(i), 'colour', i.alt));
    if (quick) return { title, money, stock: stockOf(groups, combos) };
    post = (await until(() => $('.dynamic-shipping')?.innerText, 3000)) || '';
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
    const inv = window.detailData?.globalData?.inventory?.skuInventory || {}, step = p?.price?.productLadderPrices?.[0];
    money = (p?.price?.currencyRule?.currencyPattern || '').replace('{0}', '').trim();
    if (step?.min > 1) tier = `when you order ${step.min} or more`;
    groups = (p?.sku?.skuAttrs || []).map(a => ({ id: a.id, name: a.name[0].toUpperCase() + a.name.slice(1), values: (a.values || []).map(v => ({ id: v.id, name: v.name, image: fullUrl(v.originImage || v.largeImage), usable: v.usable !== false })) }));
    combos = Object.entries(p?.sku?.skuInfoMap || {}).map(([key, s]) => {
      const pick = Object.fromEntries(key.split(';').filter(Boolean).map(x => x.split(':'))), store = inv[s.id]?.warehouseInventoryList;
      const off = groups.some(g => g.values.some(v => !v.usable && String(pick[g.id]) === String(v.id)));
      return { pick, ok: !off && (!store || store.some(w => +w.inventoryCount > 0)), qty: store ? store.reduce((n, w) => n + (+w.inventoryCount || 0), 0) : null, price: step?.price ?? null }; // no count given means the supplier did not say it is sold out
    });
    if (!combos.length && step) combos = [{ pick: {}, ok: true, price: step.price }];
    groups.forEach(g => g.values.forEach(v => add(v.image, 'colour', v.name)));
    if (quick) return { title, money, stock: stockOf(groups, combos) };
    lead = window.detailData?.globalData?.trade?.leadTimeInfo?.ladderPeriodList?.[0]?.processPeriod ?? null;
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

  const stock = stockOf(groups, combos), keys = ok => new Set(stock.groups.flatMap(g => g.values).filter(v => v.image && v.ok === ok).map(v => fileKey(v.image)));
  const inStock = keys(true), gone = keys(false);
  images.forEach(i => { const k = fileKey(i.url); i.out = stock.soldOut || gone.has(k) && !inStock.has(k); i.option = inStock.has(k); });

  return {
    stock, money, tier, delivery: { ...delivery(post, stock.max), lead },
    site: ali ? 'AliExpress' : 'Alibaba', url: location.origin + location.pathname, title: title.replace(/\s+/g, ' ').trim(),
    images, text, size: sizes || size || sizeLines(text),
    specs: [...new Map(specs.filter(([k, v]) => k?.trim() && v?.trim()).map(([k, v]) => [k.trim(), v.trim()]))],
  };
})();
