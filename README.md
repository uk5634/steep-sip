# Steep & Sip — iPhone preview

A customer-facing iOS prototype for a tea shop. It includes a tea menu, full and half cup quantities, table QR scanning, a sample UPI checkout, order/queue status, and post-order feedback.

## Open it on an iPhone with Expo Go

1. Install **Expo Go** from the App Store on your iPhone.
2. Install Node.js on your computer, then open Terminal in this project folder.
3. Run `npm install` once.
4. Run `npx expo start --tunnel`.
5. Open the Expo Go app on your iPhone and scan the QR code shown in the terminal or browser. Keep the development server running while you try the app.

The computer and iPhone do not need to be on the same Wi‑Fi when using the tunnel. The first launch asks for camera access when you choose **Scan your table QR**. For a quick preview without a printed QR code, choose **Use sample Table 04**.

The QR reader accepts payloads such as `table=04` or `https://shop.example/table/04`.

## Try the customer flow

1. Add cups from the menu: tap **½** for a half cup or **+** for a full cup.
2. Open the tea bag and continue to payment.
3. Use **Simulate UPI payment** to create a sample order with an order number and queue number.
4. Open **Orders**, confirm that you received the tea, and leave a star rating.

## Current prototype boundaries

- Checkout is explicitly in demo mode. It does not contact a UPI app or charge money. Before accepting real payments, configure the shop's UPI merchant details and connect a payment provider that verifies successful payments on a backend.
- Menu items, shop name/location, ratings, and order data are local sample data. QR scans set a table on this device only.
- The customer app shows a sample preparation timeline. A live owner notification, queue shared across devices, preparation/served controls, and real-time customer status need a backend plus an owner-facing interface.
- Menu photos load from Unsplash over the internet.

## Standalone iOS install

This project was prepared in a Linux workspace, which does not include Xcode or Apple signing credentials, so a signed `.ipa` cannot be produced here. For an app icon on the Home Screen and a standalone install, create an Expo account, install EAS CLI, then run:

```sh
npm install
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform ios --profile preview
```

EAS will guide you through Apple signing. A device-installable build requires Apple provisioning for the target iPhone; TestFlight distribution requires Apple Developer Program access. For initial testing, Expo Go is the quickest route and does not require Xcode.

## Project files

- `App.js` — customer screens and prototype interactions
- `app.json` — Expo and iOS camera permission configuration
- `package.json` — app dependencies and scripts
