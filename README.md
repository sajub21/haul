# Haul

A Chrome side panel that turns an AliExpress or Alibaba product page into a TikTok Shop, eBay or Etsy listing: full-size photos, title, description, size chart, background removal and form filling.

## Install

See [haul-beryl.vercel.app](https://haul-beryl.vercel.app) for an overview.

1. Download `haul.zip` from the [latest release](https://github.com/sajub21/haul/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose the `haul` folder.

Use the release, not a clone: the background-removal model is too large for the repository and ships only in the zip.

## Use

1. Open a product page, click Haul, then **Get this product**.
2. Check the price: Haul starts with the supplier's highest in-stock price, so add postage, fees and profit. Sold-out options are left out.
3. Choose photos. The first is the main one. **Remove backgrounds** is optional.
4. Open the new listing page on TikTok Shop, eBay (after choosing a category and condition) or Etsy and click the fill button. Haul never presses publish.

## Limits

- Computers only. Chrome on phones does not support extensions.
- On the live UK Seller Center, title and description filling is tested. Photo and size chart filling is tested on a practice form only. The size chart box appears after you choose a category.
- eBay and Etsy filling is tested on practice forms only.
- Sold-out photos are recognised when they match an option's photo. Other pictures of a sold-out colour, such as someone wearing it, are not.
- Haul fills one price. It does not build a shop's table of colours and sizes; `in-stock-options.csv` lists them.
- Supplier pages change. If a product stops reading properly, the selectors are in `haul/extract.js`.
- Supplier photos and brands can belong to someone else. Check you have the right to use them.

## Develop

`node test/lib.test.mjs` checks image address cleaning and size chart parsing. For a full local copy, put the files listed in `haul/vendor/README.md` in `haul/vendor`.
