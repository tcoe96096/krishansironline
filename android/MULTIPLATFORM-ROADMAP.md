# KSOL mobile: Android and iOS

Both Android and iPhone are first-class targets, not an Android-only release.
Proposed implementation: Kotlin Multiplatform with Compose Multiplatform for shared
UI and business logic; platform-specific adapters for secure storage, deep links,
notifications, files, and OS permissions. Reuse the existing Kotlin navigation
prototype as a starting point; do not duplicate feature implementation.

Keep the existing repository, website deployment, and backend. Audit the live
authentication and authorization contract before integrating accounts. Never embed
privileged credentials in either client. Existing website functionality must remain
independent of mobile builds.

## Migration order
1. Establish shared Gradle modules and Android host; retain the existing Android prototype until verified.
2. Establish iOS host and Xcode project; compile shared code for iOS simulator/device.
3. Separate Android and macOS CI build jobs; verify both before adding feature modules.
4. Add shared theme, navigation, auth contract and native platform adapters.
5. Implement student, teacher, exams, results, study material and current affairs with shared state and backend interfaces.

## Budget and release boundaries
Open-source framework. iOS builds require macOS/Xcode; CI availability and quotas
must be checked. Free personal-device testing is possible with Apple restrictions;
public App Store distribution normally requires paid Apple Developer membership.
No paid service or public release is authorized by this roadmap.

Status (14 December 2026): shared Kotlin Multiplatform modules, Android host and iOS host compile in CI. Android debug assemble, lint and shared unit tests passed; iOS simulator build passed in run 49350372664 (commit 38106e8). This verifies build outputs only, not physical-device install, Apple signing, production account integration or public release. Native student integrations remain individually gated; teacher portal and permanent signing remain out of scope.
