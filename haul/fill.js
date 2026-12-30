// Runs in the TikTok Shop, eBay or Etsy listing page. It fills the form and stops. The only things it clicks are TikTok's own controls for adding colours and sizes, never save, submit or publish.
globalThis.haulFill = async ({ shop, title, text, photos, size, price, options, stock }) => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const LABELS = [
    ['size', /^\W*size (chart|guide)/i],
    ['title', /^\W*(product (name|title)|title)\b/i],
    ['text', /^\W*(product )?description\b/i],
    // headings of other sections, so their inputs are never mistaken for ours
    ['price', /^\W*((retail|item|buy it now|selling|local display) )?price\b/i],
    ['stock', /^\W*stock\b/i],
    ['other', /^\W*((product )?video|category|brand|variations?|compare|sale price|(seller )?sku|product identifier|quantity|shipping|package|parcel|warranty|certificat|compliance|manufacturer|product attributes|sales info|condition|item specifics|tags|materials|personali[sz]ation)/i],
    ['photos', /^\W*((product|main) )?(images?|photos?)\b/i],
  ];
  const shown = e => e.checkVisibility?.({ visibilityProperty: true }) ?? true;
  const kindOf = field => {
    // in a table the label is the heading straight above the box
    if (field.closest('td')) { const b = field.getBoundingClientRect(), x = b.left + b.width / 2, th = [...document.querySelectorAll('th')].findLast(h => { const t = h.getBoundingClientRect(); return t.left <= x && t.right > x && t.top < b.top; }); if (th) return LABELS.find(([, re]) => re.test(th.innerText))?.[0] ?? null; }
    let kind = null;
    for (const e of document.querySelectorAll('label,legend,h1,h2,h3,h4,h5,p,span,div')) {
      if (!(e.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ').trim();
      if (!own || own.length > 40 || !shown(e)) continue;
      const hit = LABELS.find(([, re]) => re.test(own));
      if (hit) kind = hit[0];
    }
    return kind;
  };
  const files = kind => [...document.querySelectorAll('input[type=file]')].filter(i => (!i.accept || /image|png|jpe?g/i.test(i.accept)) && !i.disabled && kindOf(i) === kind);
  const toFile = ({ name, type, b64 }) => new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type });
  const give = (input, list) => {
    const dt = new DataTransfer(); list.forEach(f => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // React only notices a value set through the element's own setter
  const put = (box, value) => {
    box.focus();
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, value);
    box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); box.blur();
  };
  const until = async (test, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(120)) { const v = test(); if (v) return v; } return null; };
  const press = e => e && ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => e.dispatchEvent(new (t[0] === 'p' ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, detail: 1 })));
  // eBay and Etsy have a single photo box, sometimes with no label near it
  const photoBoxes = () => { const f = files('photos'); return f.length || shop === 'tiktok' ? f : [...files('other'), ...files('price'), ...files('title'), ...files(null)]; };
  const done = [], left = [], first = shop === 'ebay' && !window.haulFilled; // eBay's own starting values are replaced once, never the seller's later edits

  if (title) {
    const box = document.querySelector('input[name=title],textarea[name=title]') || [...document.querySelectorAll('input:not([type]),input[type=text],textarea')].find(e => shown(e) && !e.readOnly && !e.disabled && (kindOf(e) === 'title' || /product (name|title)/i.test(e.placeholder)));
    if (!box) left.push('Title: no product name box found');
    else if (box.value.trim() && !first) left.push('Title: already has text, so it was left alone');
    else { // eBay always starts with the words that were searched for
      if (box.value.trim() && box.value !== title) left.push(`Title: replaced "${box.value.trim()}"`);
      const max = box.maxLength > 0 ? box.maxLength : 255;
      put(box, title.slice(0, max));
      done.push('Title');
    }
  }

  if (text) {
    // eBay keeps its description editor in a frame of its own
    const frame = document.querySelector('iframe[title="Description" i],iframe[aria-label="Description" i]');
    let body = null; try { body = frame?.contentDocument?.body; body = body?.querySelector('[contenteditable=true]') ?? body; } catch { /* another site's frame */ }
    const box = body || [...document.querySelectorAll('[contenteditable=true],textarea')].find(e => shown(e) && !e.readOnly && !e.disabled && kindOf(e) === 'text');
    const value = () => (box.value ?? box.innerText).trim();
    if (!box) left.push('Description: no description box found');
    else if (value()) left.push('Description: already has text, so it was left alone');
    else {
      if ('value' in box) put(box, text);
      else {
        box.focus();
        const doc = box.ownerDocument, sel = doc.getSelection();
        const r = doc.createRange(); r.selectNodeContents(box); sel.removeAllRanges(); sel.addRange(r);
        const dt = new DataTransfer(); dt.setData('text/plain', text);
        box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        await wait(300);
        if (!value()) doc.execCommand('insertText', false, text);
        await wait(200);
      }
      value() ? done.push('Description') : left.push('Description: the editor did not accept the text');
    }
  }

  // Colours and sizes, in TikTok's variation table
  const addOptions = async () => {
    const flip = document.querySelector('#publish_enable_variation [role=switch]'), root = () => document.querySelector('#sale_properties');
    if (!flip) return 'TikTok shows these only after you choose a category. Choose one, then click Fill again';
    if (flip.getAttribute('aria-checked') === 'true') return 'variations were already turned on, so they were left alone';
    const label = (n, name) => [...n.querySelectorAll('button')].find(b => b.innerText.trim() === name)?.querySelector('span');
    const parts = () => [...root()?.querySelectorAll('[aria-roledescription=sortable]') ?? []].filter(e => e.querySelector('[role=combobox]'));
    const boxes = n => [...n?.querySelectorAll('input[data-id*="sale_property.value.name"]') ?? []];
    const popup = q => [...document.querySelectorAll('.p-cascader-popup ' + q)].find(shown);
    press(flip); if (!await until(() => parts().length)) return 'the variation boxes did not open';
    const used = new Set();
    for (const [k, g] of options.groups.entries()) {
      if (k) { press(label(document, 'Add variation')); // this button sits outside the variation boxes
        if (!await until(() => parts().length > k)) return `no room for ${g.name}`; }
      const std = /colou?r/i.test(g.name) ? 'Color' : /size/i.test(g.name) ? 'Size' : null, name = std && !used.has(std) ? std : g.name.slice(0, 20); used.add(name);
      parts()[k].querySelector('[role=combobox]').click();
      const item = await until(() => popup('.p-cascader-list') && [...document.querySelectorAll('.p-cascader-popup .p-cascader-list-item-label')].find(e => shown(e) && e.innerText.trim() === name), 1500);
      if (item) item.click();
      else {
        const add = popup('.p-cascader-list-footer button span'); if (!add) return `could not name ${g.name}`;
        press(add); const box = await until(() => popup('.p-cascader-list-footer input')); if (!box) return `could not name ${g.name}`;
        put(box, name); const ok = await until(() => popup('.p-cascader-list-footer button:not([disabled])')); if (!ok) return `could not name ${g.name}`;
        press(ok.querySelector('span') ?? ok); await wait(500);
        const made = [...document.querySelectorAll('.p-cascader-popup .p-cascader-list-item-label')].find(e => shown(e) && e.innerText.trim() === name); made?.click();
      }
      if (!await until(() => parts()[k].querySelector('[role=combobox]').innerText.includes(name) || parts()[k].querySelector('[role=combobox] input').value === name)) return `could not name ${g.name}`;
      for (const [n, v] of g.values.entries()) {
        if (n) { press(label(parts()[k], 'Add option')); if (!await until(() => boxes(parts()[k]).length > n)) return `no room for ${v.name}`; }
        put(boxes(parts()[k])[n], v.name.slice(0, 50)); await wait(60);
      }
    }
    const list = document.querySelector('#skus'), short = names => names.map(n => n.slice(0, 50).trim()).join('|'), want = new Map(options.rows.map(r => [short(r.names), r]));
    const total = options.groups.reduce((n, g) => n * g.values.length, 1), rows = () => [...list.querySelectorAll('tbody tr')].filter(tr => tr.querySelector('input'));
    const next = () => list.querySelector('.p-pagination-item-next:not(.p-pagination-item-disabled)'); // the table shows 50 rows a page
    await until(() => rows().length >= total || next(), 8000); await wait(600); if (!rows().length) return 'the table of options did not appear';
    const G = options.groups.length, photos = new Map(options.groups.flatMap(g => g.values).filter(v => v.photo).map(v => [v.name.slice(0, 50).trim(), v.photo]));
    let count = 0, pictures = 0;
    for (;;) {
      const full = Math.max(...rows().map(tr => tr.cells.length)); let carry = [];
      for (const tr of rows()) { // a colour's cell spans all its sizes, so later rows start further along
        const gap = full - tr.cells.length, own = [...tr.cells].slice(0, G - gap).map(c => c.innerText.trim()); carry = [...carry.slice(0, gap), ...own]; count++;
        const row = want.get(carry.join('|')) ?? { price: '', stock: '0' }, inputs = [...tr.querySelectorAll('input:not([type=file])')];
        for (const [kind, value] of [['price', row.price || price], ['stock', row.stock]]) { const box = inputs.find(i => kindOf(i) === kind); if (box && value) put(box, value); }
        const file = tr.querySelector('input[type=file]'), name = own.find(n => photos.has(n));
        if (file && name) { give(file, [toFile(photos.get(name))]); photos.delete(name); pictures++; await wait(250); }
      }
      if (count >= total || !next()) break;
      const page = () => list.querySelector('.p-pagination-item-active')?.innerText, was = page();
      next().click(); if (!await until(() => page() !== was)) break; await wait(400);
    }
    done.push(`${count} colour and size rows${pictures ? ` with ${pictures} photos` : ''}`);
    if (count < total) left.push(`Colours and sizes: only ${count} of ${total} rows were filled. Check the rest`);
    if (!stock) left.push('Stock: type how many you want to show. Sold-out pairs are already set to 0');
    return '';
  };
  let sorted = false;
  if (options) { const why = await addOptions().catch(() => 'something on the page has changed. Check what was added'); if (why) left.push('Colours and sizes: ' + why); else sorted = true; }

  if (price && !sorted) {
    const boxes = [...document.querySelectorAll('input:not([type]),input[type=text],input[type=number],input[type=tel]')].filter(e => shown(e) && !e.readOnly && !e.disabled);
    const box = boxes.find(e => e.name === 'price') || boxes.find(e => kindOf(e) === 'price');
    if (!box) left.push(shop === 'tiktok' ? 'Price: TikTok shows its box only after you choose a category. Choose one, then click Fill again' : 'Price: no price box found');
    else if (box.value.trim() && +box.value !== 0 && !first) left.push('Price: already has a number, so it was left alone');
    else { // eBay starts with a price it suggests, which can be below what the supplier charges
      if (+box.value && +box.value !== +price) left.push(`Price: replaced ${box.value}, which was there before`);
      put(box, price);
      done.push('Price');
    }
  }

  const many = first && stock && document.querySelector('input[name=quantity]');
  if (many) { put(many, stock); done.push('Quantity'); }
  if (stock && !sorted && shop === 'tiktok') {
    const box = [...document.querySelectorAll('td input')].find(e => shown(e) && !e.disabled && !e.value && kindOf(e) === 'stock');
    if (box) { put(box, stock); done.push('Stock'); }
  }

  if (photos.length) {
    if (window.haulSent) left.push('Photos: already sent to this page. Reload it to send them again');
    else {
      const list = photos.map(toFile); let sent = 0;
      const all = photoBoxes().find(i => i.multiple);
      if (all) { give(all, list); sent = list.length; }
      else {
        const used = new Set();
        for (const f of list) { // one box per photo, and the page may add the next box only after an upload
          const box = photoBoxes().find(i => !used.has(i) && !i.files.length);
          if (!box) break;
          used.add(box); give(box, [f]); sent++; await wait(700);
        }
      }
      if (sent) { window.haulSent = true; done.push(sent === 1 ? '1 photo' : sent + ' photos'); }
      if (sent < list.length) left.push(sent ? `Photos: the page had room for ${sent} of ${list.length}` : 'Photos: no photo upload box found');
    }
  }

  if (size) {
    const box = files('size').find(i => !i.files.length);
    if (box) { give(box, [toFile(size)]); done.push('Size chart'); }
    else left.push('Size chart: TikTok shows its box only after you choose a category. Choose one, then click Fill again');
  }
  if (done.length) window.haulFilled = true;
  return { done, left };
};
