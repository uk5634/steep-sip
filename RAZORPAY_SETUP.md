# Razorpay UPI test setup

## What is implemented
The app opens a Razorpay UPI Payment Link in the device browser. After returning to the app, tap Check payment status. The server verifies the link directly with Razorpay before the app confirms the order. A signed payment_link.paid webhook also marks orders paid. This is hosted UPI checkout, not the native Razorpay SDK.

## Start the backend
Use Node.js 22.13+ (node:sqlite) and npm.
```sh
cd server
npm install
cp .env.example .env
# Set Razorpay test key ID, key secret and webhook secret in .env
npm start
```
Use a persistent disk for DB_PATH on a single server instance. SQLite is not a multi-instance production store. Expose the backend using HTTPS for a device and configure the public URL in the app root .env:
```
EXPO_PUBLIC_PAYMENT_API_URL=https://your-test-server.example.com
```
Restart Expo after changing environment variables. Do not put secrets in Expo environment variables or Git.

## Configure Razorpay
1. In the Razorpay Dashboard, use Test Mode and generate test API keys.
2. Configure a webhook pointing to https://your-test-server.example.com/webhooks/razorpay, with event payment_link.paid and a strong secret matching RAZORPAY_WEBHOOK_SECRET.
3. Verify that UPI Payment Links are enabled on the merchant account. Test availability depends on account and Razorpay sandbox support. Do not use live credentials for testing.
4. Install root dependencies and run npm start. Use Expo Go or a development build on an iPhone with network access to the backend.
5. Add Masala Chai (₹35) to the cart and start payment. Complete the hosted test payment using the sandbox options available in your dashboard, then return to the app and tap Check payment status. Confirm the Orders screen displays the order only after paid verification.
6. Repeat with cancellation, failed payment, expired link, duplicate status checks, and an invalid webhook signature. The cart should remain for unpaid attempts. Test webhook delivery and retries from the dashboard.
7. Never test with a real UPI PIN or live account. Do not switch to live mode until payment reconciliation, recovery, security and production hosting have been reviewed.

## Known limitations
- No app-restart recovery of pending payments or order history; keep the app open during testing.
- Queue and preparation status are still UI placeholders; backend persists paid orders only.
- Single SQLite instance; no automated deployment or tests have been run for this change.
- Payment creation failure after a provider-side success may leave an orphan link. Add reconciliation and idempotent creation before production.
- Native in-app UPI SDK integration is not included.
