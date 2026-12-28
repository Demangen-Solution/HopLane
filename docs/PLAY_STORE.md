# Google Play

Google Play gets its own build, for passengers only. Background location needs a declaration, a video and a notice inside the app, so driver tracking stays in the APK on the website.

## Build it

1. Create HopLane's key and add it to GitHub: [ANDROID_SIGNING.md](ANDROID_SIGNING.md).
2. Raise `version` and `android.versionCode` in `app.json`.
3. Run the workflow "Manual Android standalone test APK" with `dev_backend`, `release_signing` and `play_store` on. The result is `app-release.aab`. The run stops if the bundle still asks for background location.
4. In Play Console, under app signing, upload the same key instead of letting Google create one. Then the website APK and the Play version can replace each other. A driver who has the Play version must install the APK over it.

`HOPLANE_STORE=1` changes the permissions in `app.config.js`. `EXPO_PUBLIC_DRIVER_TRACKING=off` replaces the driver screen with a note.

## Before review

- A new personal account needs a closed test with 12 testers for 14 days in a row before it can publish to everyone.
- Privacy policy: `https://hoplane.demangen.com/privacy`, with the operator's details filled in.
- Account deletion: `https://hoplane.demangen.com/account`
- Give Google a test account, because the app needs sign-in.

## Store listing (draft)

**Name:** HopLane: Karachi bus finder

**Short description:** Find your Karachi bus by fare and changes, then follow each step.

**Full description:**

Tell HopLane where you're going. It shows which Karachi buses join your stops, where to change and the fare range.

- 201 routes: Peoples Bus, Green Line, Orange Line, local buses and chingchi
- Routes known only from riders' lists are marked unconfirmed
- See when a bus may come, worked out from other riders' taps
- Follow your trip one ride at a time, and share your progress with family
- Earn coins for finished trips
- Plan without internet after your first visit

HopLane is not part of any bus operator. Fares and times are estimates.

## Data safety answers

| Data | Collected | Why |
|---|---|---|
| Name, email | Yes | Account |
| Address, phone | Only for a coin shop order | Delivery |
| Precise location | Only on live routes, while the trip is open | Checking arrival, optional family link |
| Voice | Only after pressing Send; processed by Groq, not kept | Destination by voice |
| Trips, waiting and boarding taps | Yes | Coins, bus times |
| Crash logs | Yes, without an account | Fixing errors |

Data is encrypted on the way and can be deleted in the app. Nothing is sold or used for ads.
