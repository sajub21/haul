# Haul

A Chrome side panel that turns an AliExpress or Alibaba product page into a TikTok Shop, eBay or Etsy listing: full-size photos, title, description, size chart, background removal and form filling.

## Install

See [haul-beryl.vercel.app](https://haul-beryl.vercel.app) for an overview.

1. Download `haul.zip` from the [latest release](https://github.com/sajub21/haul/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose the `haul` folder.

Use the release, not a clone: the background-removal model is too large for the repository and ships only in the zip.

## Use

1. Open a product page, click Haul, then **Get this product**.
2. Type your shop's fee, the profit you want and the stock to show. Haul works out a price for every option. Sold-out options are left out.
3. Choose photos. The first is the main one. **Remove backgrounds** is optional.
4. Open the new listing page on TikTok Shop, eBay (after choosing a category and condition) or Etsy and click the fill button. Haul never presses publish.

## Limits

- Computers only. Chrome on phones does not support extensions.
- On the live UK Seller Center, filling the title, description, photos, size chart, price, stock and colour and size table is tested, without submitting. Choose a category first: TikTok hides most boxes until then.
- On the live eBay UK form, filling the title, description, photos, price and quantity is tested, without listing. eBay starts with its own title and price; Haul replaces them the first time and tells you. Etsy is tested on a practice form only.
- Sold-out photos are recognised when they match an option's photo. Other pictures of a sold-out colour, such as someone wearing it, are not.
- Only TikTok gets its table of colours and sizes filled. For eBay and Etsy, `in-stock-options.csv` lists them with your prices.
- Tax is not part of the profit figure.
- Watched products are checked only while Chrome is open. A site can ask for a check or sign-in, and then Haul says it could not look.
- The brand warning uses a fixed list and does not look at photos.
- Supplier pages change. If a product stops reading properly, the selectors are in `haul/extract.js`.
- Supplier photos and brands can belong to someone else. Check you have the right to use them.

## Develop

`node test/lib.test.mjs` checks the parsing, price, brand, tidying and stock comparison code. For a full local copy, put the files listed in `haul/vendor/README.md` in `haul/vendor`.
