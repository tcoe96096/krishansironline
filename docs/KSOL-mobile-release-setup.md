# KSOL mobile release checklist

The Android and iOS simulator builds at bc12f8345df4307802b0ab912e9aa599d24b505d succeeded in run 48057003101. Debug APKs are for testing, not the public update channel. No public signed Android release has been published as of 2026-12-08.

## 1. Exact approved artwork
On branch feature/ksol-global-mobile-design, upload both files together to android/branding:
- launcher.png — SHA-256 90fdc82b9b13bddbff7715ec98c22de1cc3f269fded459808e6f92b47466fe69
- badge.png — SHA-256 db55ee98fe512d29298c1e3f8c682aa7350957283472bff1c5bcbde4a8c458d3

The build verifies these hashes. Do not publish before the two assets are present.

## 2. Persistent signing (owner action)
If an established release key exists, reuse it. Otherwise generate a dedicated key locally with JDK keytool, e.g. keytool -genkeypair -keystore ksol-release.p12 -storetype PKCS12 -alias ksol -keyalg RSA -keysize 3072 -validity 10000 . Choose strong passwords locally; keep an encrypted offline backup. Do not commit the key or passwords or paste them into chat.

Configure repository Actions secrets KSOL_ANDROID_KEYSTORE_BASE64 (base64-encoded key file), KSOL_ANDROID_KEYSTORE_PASSWORD, KSOL_ANDROID_KEY_ALIAS, KSOL_ANDROID_KEY_PASSWORD. For PKCS12 use the same store/key password. Set Actions variable KSOL_ANDROID_SIGNER_SHA256 to the certificate SHA-256 fingerprint without colons (keytool -list -v -keystore ksol-release.p12 -alias ksol). Do not rotate this key casually. A previously installed debug build with a different certificate cannot be upgraded in place by a release APK; back up necessary data before migration.

## 3. Publish
After both logos and signing configuration are verified, tag the verified branch commit with a monotonically increasing Android version code, starting with android-v3. The tag triggers android-signed-release.yml, which checks branding, compiles, signs, verifies the certificate, and publishes KSOL.apk as a GitHub prerelease. Never create the release tag from an unverified commit. Check the workflow result and install on a test device before wider distribution.

## 4. User updates
Profile → Settings → App Updates → Check for updates → Download update APK. The update panel compares the installed version code against published android-vN releases with the official KSOL.apk asset. The user approves the Android installation; signature matching is enforced by Android.

## iOS
The existing workflow builds an unsigned simulator app, not an installable iPhone IPA. No public iPhone installation is claimed. Website/PWA remains a separate zero-cost distribution option.
