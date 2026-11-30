# Prospect Texter

A one-page tool for texting prospects who haven't booked their Fit Start.

**Use it:** open the GitHub Pages site → type your name → pick *My phone* or *Google Voice* →
open **Load a prospect spreadsheet** and choose your club's Prospect Tracker `.xlsx`.

- **🔥 Hot** – haven't booked and haven't been texted yet, newest added date first.
- **💬 Texted** – you texted them; oldest first so you know who to follow up with.
- **🧊 Cold** – not interested (from the sheet, or you tapped *Not interested*).
- **👟 Showed** – did a Fit Start but didn't buy (not the "book your fit start" text).
- **✅ Booked/Bought** – bought, rebooked, or has a Fit Start scheduled.

Texting from **My phone** opens Messages with the text filled in. **Google Voice** copies
the text and opens that person's Google Voice chat — just paste and send.

Spreadsheets are read in your browser and saved only on that device. No prospect data is
stored in this repo (the site is public), so don't commit tracker files here.

## Google Sheet sync (optional, recommended)

Connect the page to the team's tracker sheet so every tap updates the sheet and everyone
sees the same list on any phone.

1. Open the tracker Google Sheet → **Extensions → Apps Script**.
2. Delete what's there, paste in everything from [`apps-script/Code.gs`](apps-script/Code.gs).
3. Change `PASSCODE` at the top to something only your team knows. Save (💾).
4. **Deploy → New deployment** → gear icon → **Web app**.
   Execute as: **Me**. Who has access: **Anyone**. Click **Deploy** and allow access.
   (Google will warn the app isn't verified — it's your own script: *Advanced → Go to … (unsafe)*.)
5. Copy the **Web app URL**. On the Prospect Texter page open **🔗 Google Sheet sync**, paste
   the URL and passcode, tap **Connect**. Do this once on each phone.

The sheet needs a tab named `Prospects` with the tracker headers (Status, Prospect, Phone,
Added date, …). If you change the script later, use **Deploy → Manage deployments → Edit →
New version** so the URL stays the same.
