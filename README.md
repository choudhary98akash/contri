# Alfadev Contribution Form

A custom, static contribution form styled in the Alfadev aesthetic. It collects **Name, Email, Payment made, and optional WhatsApp number** and records submissions to **Google Sheets** for free using a Google Apps Script Web App.

## Files

- `index.html` — form markup
- `styles.css` — Alfadev-inspired dark theme styling
- `script.js` — client-side validation and submission
- `README.md` — this setup guide

## Free Google Sheets setup

### 1. Create the Google Sheet

1. Go to [Google Sheets](https://sheets.google.com) and create a new spreadsheet.
2. Name it something like `Alfadev Contributions`.
3. In row 1, add these headers exactly:

| A | B | C | D | E | F |
|---|---|---|---|---|---|
| Timestamp , Name , Email , WhatsApp , Amount , Source 

### 2. Add the Apps Script

1. In the sheet, open **Extensions > Apps Script**.
2. Delete any default code and paste this:

```javascript
function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var p = e.parameter || {};

    var timestamp = p.timestamp || new Date().toISOString();
    var name = p.name || '';
    var email = p.email || '';
    var whatsapp = p.whatsapp || '';
    var amount = p.amount || '';
    var source = p.source || '';

    sheet.appendRow([timestamp, name, email, whatsapp, amount, source]);

    // Optional email notification: set your email address to get notified on each submission.
    var notifyTo = 'YOUR_EMAIL@example.com';
    if (notifyTo && notifyTo !== 'YOUR_EMAIL@example.com') {
      var subject = 'New contribution: ' + (name || 'Unknown') + (amount ? ' (' + amount + ')' : '');
      var body = [
        'New contribution received',
        '',
        'Name: ' + name,
        'Email: ' + email,
        'WhatsApp: ' + (whatsapp || 'Not provided'),
        'Amount: ' + amount,
        'Source: ' + source,
        'Timestamp: ' + timestamp
      ].join('\n');

      MailApp.sendEmail({
        to: notifyTo,
        subject: subject,
        body: body,
        replyTo: email || undefined
      });
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// Optional: allow GET for quick testing in browser
function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ status: 'ok', message: 'Contribution endpoint is running.' }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

3. Optional notification: set `notifyTo` to your email address. Apps Script will email you on each submission via `MailApp`.  
4. Click **Save**.

### 3. Deploy as a Web App

1. Click **Deploy > New deployment**.
2. Click the gear icon and choose **Web app**.
3. Set:
   - **Description**: `Contribution form endpoint`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
4. Click **Deploy** and authorize the script when prompted.
5. Copy the **Web App URL** (looks like `https://script.google.com/macros/s/.../exec`).

> If you change the script later, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

### 4. Connect the form

1. Open `script.js`.
2. Replace the placeholder:

```js
const GOOGLE_SCRIPT_URL = 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE';
```

with your actual Web App URL.

### 5. Test

1. Open `index.html` in a browser (or serve the folder with any static server).
2. Submit a test entry.
3. Confirm a new row appears in the Google Sheet.

## Notes

- **Free**: Google Sheets + Apps Script are free for normal usage.
- **Static hosting**: This form can be hosted on GitHub Pages, Netlify, Vercel, Cloudflare Pages, or any static host.
- **No-cors submission**: Static sites submit to Apps Script using `mode: "no-cors"`, so the browser can't read the response body. The script assumes success if the request is sent; verify by checking the sheet during initial setup.
- **Anti-spam/abuse (client-side)**: honeypots, 4s minimum fill time, 60s cooldown, 10-minute duplicate-payload block, max 5 attempts per session, input sanitization, and request timeout. These deter casual bots but are not server-enforced.
- **Real protection**: For strong protection, add server-side rate limiting + CAPTCHA (Turnstile/reCAPTCHA) via a serverless proxy or Apps Script checks. Do not put secrets in frontend JS.
- **Privacy**: Only collect what you need. The form note tells users details are used for contribution tracking and community communication.
- **WhatsApp format**: The form accepts international formats and validates for 8–15 digits.

## Customization

- Update colors/fonts in `styles.css` `:root` variables.
- Add/remove fields in `index.html`, then mirror them in `script.js` payload and Apps Script `appendRow`.
- Change the destination brand link in the header/footer if this is not hosted under alfadev.in.
