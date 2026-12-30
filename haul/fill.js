// Runs in the TikTok Shop, eBay or Etsy listing page. It fills the form and stops: it never clicks anything on the page.
globalThis.haulFill = async ({ shop, title, text, photos, size, price }) => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const LABELS = [
    ['size', /^\W*size (chart|guide)/i],
    ['title', /^\W*(product (name|title)|title)\b/i],
    ['text', /^\W*(product )?description\b/i],
    // headings of other sections, so their inputs are never mistaken for ours
    ['price', /^\W*((retail|item|buy it now|selling|local display) )?price\b/i],
    ['other', /^\W*((product )?video|category|brand|variations?|compare|sale price|sku|stock|quantity|shipping|package|parcel|warranty|certificat|compliance|manufacturer|product attributes|sales info|condition|item specifics|tags|materials|personali[sz]ation)/i],
    ['photos', /^\W*((product|main) )?(images?|photos?)\b/i],
  ];
  const shown = e => e.checkVisibility?.({ visibilityProperty: true }) ?? true;
  const kindOf = field => {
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
  // eBay and Etsy have a single photo box, sometimes with no label near it
  const photoBoxes = () => { const f = files('photos'); return f.length || shop === 'tiktok' ? f : [...files('other'), ...files('price'), ...files('title'), ...files(null)]; };
  const done = [], left = [];

  if (title) {
    const box = document.querySelector('input[name=title],textarea[name=title]') || [...document.querySelectorAll('input:not([type]),input[type=text],textarea')].find(e => shown(e) && !e.readOnly && !e.disabled && (kindOf(e) === 'title' || /product (name|title)/i.test(e.placeholder)));
    if (!box) left.push('Title: no product name box found');
    else if (box.value.trim()) left.push('Title: already has text, so it was left alone');
    else {
      const max = box.maxLength > 0 ? box.maxLength : 255;
      box.focus();
      // React only notices a value set through the element's own setter
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, title.slice(0, max));
      box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); box.blur();
      done.push('Title');
    }
  }

  if (text) {
    // eBay keeps its description editor in a frame of its own
    const frame = document.querySelector('iframe[title="Description" i],iframe[aria-label="Description" i]');
    let body = null; try { body = frame?.contentDocument?.body; } catch { /* another site's frame */ }
    const box = body || [...document.querySelectorAll('[contenteditable=true],textarea')].find(e => shown(e) && !e.readOnly && !e.disabled && kindOf(e) === 'text');
    const value = () => (box.value ?? box.innerText).trim();
    if (!box) left.push('Description: no description box found');
    else if (value()) left.push('Description: already has text, so it was left alone');
    else {
      box.focus();
      if ('value' in box) {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, text);
        box.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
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

  if (price) {
    const boxes = [...document.querySelectorAll('input:not([type]),input[type=text],input[type=number],input[type=tel]')].filter(e => shown(e) && !e.readOnly && !e.disabled);
    const box = boxes.find(e => e.name === 'price') || boxes.find(e => kindOf(e) === 'price');
    if (!box) left.push(shop === 'tiktok' ? 'Price: TikTok shows its box only after you choose a category. Choose one, then click Fill again' : 'Price: no price box found');
    else if (box.value.trim() && +box.value !== 0) left.push('Price: already has a number, so it was left alone');
    else {
      box.focus();
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, price);
      box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); box.blur();
      done.push('Price');
    }
  }

  if (photos.length) {
    if (window.haulSent) left.push('Photos: already sent to this page. Reload it to send them again');
    else {
      const list = photos.map(toFile); let sent = 0;
      const many = photoBoxes().find(i => i.multiple);
      if (many) { give(many, list); sent = list.length; }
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
  return { done, left };
};
