# Naija Ride

Landing page, sign-up and log-in, daily check-in, vehicle investments, wallet, referrals, profile pages and an admin page.
No installs needed: it uses only what is built into Node.js 22.13 or newer.

## Run it on your computer (Windows)
1. Copy `.env.example` to a new file named `.env` (same folder). Open it and set `ADMIN_PASSWORD`. Leave `INVITE_CODE` out to let anyone sign up, or set it to keep sign-up invite-only.
2. Double-click `start.bat` (or run `node server.js` in the VS Code terminal).
3. Open http://localhost:3000 . The app is at /app, the admin page at /admin (username `admin`).

Run `node test.js` any time to check everything still works.

## The rules built in
- **Sign up / log in:** `/app?mode=login` opens log-in, `/app?mode=signup` opens sign-up.
- **Referral:** the code is 5 letters of the person's name (swapped for random ones if taken). Link: `/app?ref=CODE` fills the code in at sign-up. ₦350 is paid when the friend's first deposit is confirmed (set `REFERRAL_TRIGGER=signup` in `.env` to pay at sign-up instead).
- **Check-in:** ₦50 once every 24 hours, with a streak counter.
- **Cash back (instant) and daily return:** the moment someone invests they get a one-time cash back (Bicycle ₦200, Bike ₦300, Keke ₦400, Car ₦500, Truck ₦1,000). Then the daily return is added automatically every 24 hours (Bicycle ₦700, Bike ₦1,200, Keke ₦1,700, Car ₦2,200, Truck ₦3,500). Prices: Bicycle ₦5,000, Bike ₦10,000, Keke ₦15,000, Car ₦20,000, Truck ₦30,000.
- **Deposit:** the person transfers to the account in `.env`, writes their **payment code** (like NR-00123) in the transfer description, taps "I have made the transfer", and you match it in your bank app and approve it in /admin. Until then it does not show in their wallet or balance.
- **Withdraw:** minimum ₦15,000, open only on the 8th of every month (Lagos time). New bank details are saved automatically; each person can keep 2 accounts. A withdrawal PIN is required.
- Withdrawals are held when requested. In /admin tap **Mark paid** after you send the money, or **Reject** to refund.

## Settings (`.env` file or environment variables)
| Name | What it does |
|---|---|
| ADMIN_PASSWORD | Password for /admin. Admin is off if empty. |
| INVITE_CODE | If set, people need it to sign up. |
| BANK_NAME, BANK_ACCOUNT_NUMBER, BANK_ACCOUNT_NAME | Shown on the Deposit screen (default MoneyMaster PSB, 7054532089). |
| PUBLIC_URL | Your real web address once online (used in referral links). |
| SUPPORT_WHATSAPP, SUPPORT_EMAIL | Buttons in the Help Center. |
| PAYSTACK_SECRET_KEY | Optional. Turns on online card/bank payments that confirm by themselves. |
| EARNINGS_MODE | `off` stops cash back payouts. |
| DATA_DIR | Where the database lives. Use a persistent disk when hosting. |
| NODE_ENV=production, TRUST_PROXY=1 | Set both when hosted online. |

## Put it online
Any host that runs Node 22.13+ with a persistent disk (a VPS, Railway, Render, Fly.io). Start command: `node server.js`.
Set the settings above, set `DATA_DIR` to the disk, use HTTPS, and point your domain at it. Back up `naijaride.db` often: it holds everyone's balances.
Optional Paystack: add your secret key and, in the Paystack dashboard, set the webhook URL to `https://your-site/api/paystack/webhook`.

## Change vehicles or prices
Edit `VEHICLES` at the top of `server.js`.

See `ADMIN-GUIDE.md` for your daily, weekly and monthly duties and how to go public for free.

## Before real money
Cash back is paid by the app automatically, so it must be covered by real income from real vehicles. Get legal advice on investment rules in Nigeria. Set `EARNINGS_MODE=off` if payouts are not covered. The Terms page is a plain draft: have a lawyer review it.
