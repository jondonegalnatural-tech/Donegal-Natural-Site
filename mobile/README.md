# Donegal Natural for iPhone

This is the native iPhone app for Donegal Natural. The first release is for admin accounts. Store and salesman access can be opened later without rebuilding the website from scratch.

The app loads the live wholesale login and admin portal, so portal updates show up without a new App Store build.

## Who can sign in

Edit both of these lists together:

- `mobile/src/constants/app.ts` → `APP_ALLOWED_ROLES`
- `js/native-app.js` → `ALLOWED_ROLES`

Current value: `admin` only.

For the customer rollout, add `salesman` and `customer`.

## Run locally

```bash
cd mobile
npx @expo/agent-cli start
```

Then open the project in Expo Go on an iPhone, or make a development build.

## TestFlight

The Expo project is `@jondonegalnatural-tech/donegal-natural`. The App Store Connect app is Donegal Natural, Apple ID `6849595088`, bundle ID `com.donegalnatural.app`.

Build 1.0.0 (2) is processed and ready for internal testing. To install it:

1. Open [TestFlight for Donegal Natural](https://appstoreconnect.apple.com/apps/6849595088/testflight/ios).
2. Open the internal group **Team (Expo)** and add the App Store Connect user who should test.
3. On the iPhone, install TestFlight, open the invitation, and install Donegal Natural.

Later uploads need the App Store Connect API key in the environment, then:

```bash
cd mobile
export EXPO_ASC_API_KEY_PATH=/path/to/AuthKey.p8
export EXPO_ASC_KEY_ID=YOUR_KEY_ID
export EXPO_ASC_ISSUER_ID=YOUR_ISSUER_ID
npx eas-cli@latest submit -p ios --profile production --id BUILD_ID
```

The privacy policy URL for the listing is https://www.donegalnaturaldogtreats.com/privacy.
