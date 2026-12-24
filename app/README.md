# Jade Lattice 9 for Android

The same game as the website, packed inside an app with Capacitor 8. There is one copy of the game: `build-www.mjs` copies it from the folder above.
What differs in the app: its two fonts are inside, the phone's back button closes the Menu and then leaves, it draws behind the phone's bars, and it asks for no permissions, not even the internet.

## Build (Android Studio with the Android 16 SDK, Node 22 or newer)

    npm ci
    npm run sync                                  # copies the game in
    cd android
    ./gradlew assembleDebug                       # app/build/outputs/apk/debug/app-debug.apk, to try on a phone
    ./gradlew bundleRelease                       # app/build/outputs/bundle/release/app-release.aab, for Google Play (unsigned)

Run `npm run sync` again after every change to the game. `node icons.mjs` (from PowerShell, it starts Microsoft Edge) redraws the icons and `store/icon-512.png`. The store screenshots and the feature picture are not made yet.

## A new version

Raise `versionCode` (every upload needs a higher whole number) and `versionName` in `android/app/build.gradle`. The menu shows the name and the commit inside.

## Signing, once, by the owner

Google Play takes only signed bundles. In Android Studio: Build, Generate Signed App Bundle, Create new. Keep the key file and its passwords in a password manager and a second place, never in git (`.gitignore` leaves `*.jks` and `*.keystore` out).
The app's id, `io.github.evirtual.jadelattice9`, cannot change after the first upload.

`store/listing.md` has the texts and the answers for the forms in Play Console.
