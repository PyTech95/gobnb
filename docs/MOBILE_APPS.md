# GoBnB Android & iOS apps

The website and the mobile apps share **one codebase** (`frontend/`).
The React app is wrapped as native Android and iOS apps with
[Capacitor](https://capacitorjs.com) (v8). The native projects live in
`frontend/android` and `frontend/ios`.

## How it fits together

```
React app (frontend/src)  ──build──►  frontend/build  ──cap sync──►  android/ + ios/
                                         │
                                         └──► website (any static host)
Both talk to the same FastAPI backend over HTTPS (REACT_APP_BACKEND_URL).
```

* Inside the app the mobile layout is always used (`src/lib/native.js`, `isNativeApp`).
* Android back button goes back in the app and exits on the home screen.
* The service worker (offline cache) runs only on the website, not in the apps.
* The backend allows the app origins `capacitor://localhost` and `https://localhost` in CORS.

## Build the apps

Requirements: Node 22+, Android Studio (Android), a Mac with Xcode + CocoaPods (iOS).

```bash
cd frontend
yarn install
# The app needs the full public URL of the API:
REACT_APP_BACKEND_URL=https://api.your-domain.com \
REACT_APP_PUBLIC_WEB_URL=https://your-domain.com \
yarn build:mobile          # = craco build && cap sync

yarn android               # opens Android Studio → Run / Build > Generate Signed Bundle (AAB)
yarn ios                   # opens Xcode → Product > Archive → upload to App Store Connect
```

Run `yarn build:mobile` again after every frontend change.

## Before publishing to the stores

1. **Real backend URL over HTTPS** (apps cannot use `localhost`).
2. **App id**: `com.gobnb.app` in `frontend/capacitor.config.json`. Change it now if you
   want a different one; it cannot change after the first store release.
3. **Icons & splash**: placeholder icons were generated from `frontend/assets/`.
   Replace `assets/icon-only.png` and `assets/icon-foreground.png` (1024×1024) with the real
   logo, then run `npx @capacitor/assets generate --iconBackgroundColor '#e07b39'`.
4. **Store accounts**: Google Play Console (one-time USD 25) and Apple Developer Program
   (USD 99/year).
5. **Privacy policy URL** and account-deletion option (both stores require these for apps with login).
6. Google sign-in inside the apps needs the native Google sign-in plugin; until then the
   email/password login is used (the Google button is hidden when no client id is set).

## Push notifications (next step)

Add `@capacitor/push-notifications` + Firebase Cloud Messaging (Android) and APNs (iOS),
store each device token on the user in the backend, and send a push on new booking
requests, booking accepted/declined and new chat messages.
