# AIEL Design & Printing Studio

Custom cotton T-shirts in Puducherry. This is a standalone export of the AIEL storefront, version 1, prepared for a GitHub repository.

## Getting started

Keep `index.html`, `style.css`, `app.js` and `assets/` together in the repository root. No package installation or build is required. Use a static web server to preview the folder. With Python installed on Windows, open PowerShell in this folder and run the following command.

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Open [the local preview](http://127.0.0.1:8000/) in your browser. Press Ctrl+C in PowerShell to stop.

## Editing the shop

- `index.html` contains the main navigation, the ordering guide, FAQs and contact links.
- `style.css` contains the brand colours, type and responsive layout.
- `app.js` contains the package options, print preview, bag and WhatsApp quote draft.
- `assets/` contains the product imagery, fonts, font licences and customer PDF.

If a price changes, check the package data, home page banner, starting price badge and customer PDF. Keep the WhatsApp number consistent in the HTML, JavaScript and PDF.

## Order flow

The bag and preview images are stored in the customer's browser. The WhatsApp action prepares an enquiry. Customers send that message themselves and attach original artwork in WhatsApp. The studio confirms the design, stock, total and date. This site has no payment processor or order database.

## Testing a change

1. Compare all three print packages and open the print-size guide.
2. Preview a design on the front and back. Add two Signature tees and check the ₹1,398 estimate at the original prices.
3. Switch between pickup and delivery. Check that delivery asks for a six-digit PIN.
4. Test the customer PDF, contact links and phone layout.

## Version control

This export contains no hosting credentials or Git history. Upload the extracted contents to your own repository. This copy has no deployment link to the original ChatGPT Site. Review future changes in a pull request and publish them separately using your chosen host.
