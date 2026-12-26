# Android signing

The APK on the website has been signed with Expo's public test key. Anyone can sign with that key, so a public release needs HopLane's own.

Android installs an update only when it carries the same signature. People with the test-signed app must uninstall it once before they can install a release-signed one. Trips saved on the phone go with it; accounts and points stay on the server.

## Create the key once

Run this on the owner's computer. It needs Java. Use a long password of letters and digits only.

```bash
keytool -genkeypair -keystore hoplane.keystore -alias hoplane -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=HopLane"
base64 -w0 hoplane.keystore > hoplane.keystore.txt
```

On a Mac, use `base64 -i hoplane.keystore -o hoplane.keystore.txt`.

Keep `hoplane.keystore` and its password in two safe places, never in the repository or a chat. If either is lost, installed apps can't be updated.

## Give it to GitHub

In the repository, open Settings, Secrets and variables, Actions, and add:

- `HOPLANE_KEYSTORE_BASE64`: the text in `hoplane.keystore.txt`
- `HOPLANE_KEYSTORE_PASSWORD`: the password

Then run the workflow "Manual Android standalone test APK" with `release_signing` on. It stops if a secret is missing or the result still carries the test signature.

Raise `version` and `android.versionCode` in `app.json` for every release. Android refuses an update whose code is lower.
