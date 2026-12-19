# KSOL mobile development (Android + iOS)

The existing android directory now contains the common mobile Gradle project, an
Android application host, and an iOS SwiftUI host. The shared Compose UI is used
by both clients; six module destinations are placeholders, not live features.
No backend, credentials, migrations, production website or release settings changed.

## Toolchain
JDK 17, Gradle 8.11.1, Android SDK 35, Kotlin 2.2.21, Compose 1.9.3.
Android: open android in Android Studio or run
`gradle -p android :app:assembleDebug :app:lintDebug`.
iOS: use macOS with a compatible Xcode 26.0 toolchain, Android SDK, Gradle on PATH
and XcodeGen. Run `cd android/iosApp && xcodegen generate`, then
`xcodebuild -project KSOL.xcodeproj -scheme KSOL -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build`.
The iOS app target is generated from project.yml; device builds require signing.
A Gradle wrapper is still pending. Neither client is build-verified until CI succeeds.

## Next
Audit existing auth and server authorization, then integrate secure session storage,
native student/teacher portals, server-authoritative timed tests, results, learning
content and current affairs. Never embed privileged keys. Review store SDK and signing
requirements separately before release.
