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

The Expo project is `@jondonegalnatural-tech/donegal-natural`. The iOS bundle ID `com.donegalnatural.app` is registered on Apple team `SSJ95M6KZ9`.

Apple does not allow the App Store Connect app record to be created with an API key. Before the finished build can be uploaded:

1. Open [App Store Connect](https://appstoreconnect.apple.com/apps).
2. Choose the plus button, then New App.
3. Set the platform to iOS, the name to Donegal Natural, the primary language to English (U.S.), and the bundle ID to `com.donegalnatural.app`.
4. Use a unique SKU such as `donegal-natural-ios`.
5. Leave user access on Full Access so the App Store Connect API key can see the new app.

After that record exists, upload the production build:

```bash
cd mobile
npx eas-cli@latest submit -p ios --profile production --id BUILD_ID
```

Then add internal testers in TestFlight after Apple finishes processing the build.

The privacy policy URL for the listing is https://www.donegalnaturaldogtreats.com/privacy.
