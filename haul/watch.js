// Checks watched products. Used by the side panel and by the daily check in the background.
globalThis.WATCH = (() => {
  const all = async () => (await chrome.storage.local.get('watch')).watch ?? [];
  // read again right before saving, because the panel and the background can both be at work
  const save = async (url, change) => { const list = await all(), i = list.findIndex(w => w.url === url); if (i >= 0) { list[i] = { ...list[i], ...change(list[i]) }; await chrome.storage.local.set({ watch: list }); } return badge(); };
  const news = w => w.last ? HAUL.changes(w.base, w.last) : [];
  const badge = async () => { const n = (await all()).filter(w => news(w).length).length; await chrome.action.setBadgeBackgroundColor({ color: '#e8ff1f' }); await chrome.action.setBadgeText({ text: n ? String(n) : '' }); };
  const loaded = id => new Promise(ok => {
    const end = () => { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); ok(); }, on = (tab, c) => tab === id && c.status === 'complete' && end(), t = setTimeout(end, 20000);
    chrome.tabs.onUpdated.addListener(on);
  });
  // Both sites build their stock in the page, so the product is opened in a background tab and closed again.
  const check = async w => {
    let r = null, tab;
    try {
      tab = await chrome.tabs.create({ url: w.url, active: false }); await loaded(tab.id);
      for (let go = 0; go < 2 && !r?.stock?.max; go++) {
        if (go) await new Promise(ok => setTimeout(ok, 4000));
        const target = { tabId: tab.id };
        r = await chrome.scripting.executeScript({ target, world: 'MAIN', func: () => { globalThis.HAUL_QUICK = true; } }).then(() => chrome.scripting.executeScript({ target, world: 'MAIN', files: ['lib.js', 'extract.js'] })).then(x => x[0]?.result, () => null);
      }
    } catch { /* counted as not checked below */ }
    if (tab) await chrome.tabs.remove(tab.id).catch(() => {});
    const ok = !!(r?.title && r.stock.max);
    await save(w.url, () => ok ? { last: HAUL.snapshot(r), at: Date.now(), tried: Date.now(), failed: false } : { tried: Date.now(), failed: true });
    return ok;
  };
  const add = async p => { const list = await all(), base = HAUL.snapshot(p); await chrome.storage.local.set({ watch: [...list.filter(w => w.url !== p.url), { url: p.url, title: p.title, site: p.site, base, last: null, at: Date.now(), tried: Date.now() }] }); return badge(); };
  const drop = async url => { await chrome.storage.local.set({ watch: (await all()).filter(w => w.url !== url) }); return badge(); };
  const seen = url => save(url, w => ({ base: w.last ?? w.base }));
  return { all, news, badge, check, add, drop, seen };
})();
