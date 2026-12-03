# Your role as owner and designer of Naija Ride

You do two jobs: you **design and look after the website**, and you **confirm the money**. The instant cash back and the daily returns are automatic, so you do NOT add them by hand.

## Example: confirming one deposit, step by step
1. **Chidi** opens Wallet > Deposit. The app shows him his code **NR-00007** and your account (MoneyMaster PSB 7054532089).
2. He sends ₦20,000 from his bank and writes **NR-00007** in the transfer description. Then he taps **I have made the transfer** and types his name, "Chidi Okafor".
3. Nothing shows in his wallet yet. The request waits for you.
4. You open `/admin`. You see: Chidi Okafor, code NR-00007, ₦20,000, sent from Chidi Okafor.
5. You open your MoneyMaster PSB app and look for a credit of ₦20,000 with NR-00007 in the description (or from Chidi Okafor).
6. Found it? Tap **Approve** and confirm. His wallet shows ₦20,000 immediately. Not found? Leave it, or tap **Reject** after a day or two. Never approve without seeing the money in your bank.

## Every day (about 10 minutes)
1. Open your website once to check it is running. If it is down, start it again (double-click `start.bat`).
2. Open `/admin` (username `admin`).
3. Open your MoneyMaster PSB app next to it.
4. For each **deposit** waiting in /admin, find the money in your bank app. It must match:
   - the **payment code** (like NR-00123) written in the transfer description,
   - the **amount**,
   - the **sender name**.
   If all match, tap **Approve**. The user's wallet is credited at once. If you cannot find the money, do nothing (or **Reject** after a day or two). Never approve from a screenshot alone: check your real bank balance. Fake alert screenshots are the most common fraud.
   If the bank hides the description, match by amount + sender name + time, or ask the user for their receipt.
5. Answer messages on the WhatsApp / email you put in `.env`.

## On the 8th of every month (withdrawal day)
1. Open `/admin`. The checklist says "TODAY IS WITHDRAWAL DAY".
2. For each **withdrawal**, send that exact amount from your bank app to the bank, account number and name shown.
3. Tap **Mark paid**. If you cannot pay it or something looks wrong, tap **Reject**: the money goes back to the user's wallet.
Users can only request withdrawals on the 8th, minimum ₦15,000, and need their PIN.

## Every week
- **Back up** the file `data/naijaride.db` (copy it to Google Drive or a flash drive). It holds everyone's balances. If you lose it, you lose everything.
- Look at "Daily returns paid per day" and "Wallet balances owed" on /admin. Your real income from the vehicles must be enough to cover these. If it is not, set `EARNINGS_MODE=off` in `.env` and restart until you fix it.
- Look at the Users table for strange sign-ups (many accounts with the same name, same phone patterns, or lots of referrals).

## What you can change (as the designer)
- Vehicle prices and daily cash back: the `VEHICLES` list at the top of `server.js`.
- Withdrawal day, minimum, referral bonus, check-in reward: constants at the top of `server.js`.
- Deposit bank details, support WhatsApp/email, admin password: the `.env` file.
- Look and wording: the files in the `public` folder (`index.html`, `style.css`, `app.js`, `terms.html`).
After any change, stop the site (Ctrl + C) and start it again. Run `node test.js` to check nothing broke.

## Keep safe
- Never share `.env`, your admin password or the database file.
- Use a strong admin password and change it if anyone else has seen it.
- Do not pay anyone who contacts you offering to "boost", "verify" or "host" the site. Pay only well-known companies directly on their own websites.

## Taking it public without paying for a domain
Free option: run it on your computer and give it a public address with **ngrok** (free account).
1. Sign up at ngrok.com, install ngrok, and add your token (ngrok shows the command).
2. Start Naija Ride (`start.bat`).
3. In a second window run: `ngrok http 3000`. Your free account has one fixed address that looks like `something.ngrok-free.dev`. It does not change when you restart.
4. In `.env` set `PUBLIC_URL=https://something.ngrok-free.dev` and `TRUST_PROXY=1`, then restart Naija Ride.
5. Share that address.
Limits: your computer must stay on, awake and online, or the site is down. The free plan has monthly data limits and may show visitors a short ngrok notice page. Check ngrok's current limits in your dashboard.
Later, when you can afford it, a small paid server and a domain from a well-known company is the proper setup.

## Before you invite strangers
Cash back is paid from the money that comes in. The daily amounts are high compared with the prices, so make sure real vehicle income covers every payout, and speak to a Nigerian lawyer about investment rules (SEC). Start with people you know, keep records, and be honest that money can be lost.
