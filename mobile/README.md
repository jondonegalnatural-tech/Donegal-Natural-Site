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

This machine cannot sign an iPhone build. After the Apple Developer account is connected:

1. Create an Expo account if needed, then run `npx eas-cli@latest login` inside `mobile/`.
2. Run `npx eas-cli@latest init` to link the project.
3. In [App Store Connect](https://appstoreconnect.apple.com), create an app with bundle ID `com.donegalnatural.app`.
4. Run `npx eas-cli@latest credentials -p ios` and choose the Donegal Natural Apple team.
5. Build and upload:

```bash
cd mobile
npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios --profile production --latest
```

6. In App Store Connect, add internal testers in TestFlight after Apple finishes processing the build.

The privacy policy URL for the listing is https://www.donegalnaturaldogtreats.com/privacy.
