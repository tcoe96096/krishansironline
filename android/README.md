# KSOL native Android foundation

Independent Kotlin + Jetpack Compose project in the existing KSOL repository.
This first development build is a navigation shell only. No production services,
credentials, database migrations, website files, or release settings are changed.

Build prerequisites: JDK 17, Android SDK 35, Gradle 8.11.1.
Open the android directory in Android Studio, or run
`gradle -p android :app:assembleDebug` from the repository root with Gradle 8.11.1 installed.
A Gradle wrapper and CI build verification are pending. Debug APK is not yet verified.
The pinned toolchain and target SDK are initial development defaults, not a Play Store
release compatibility claim. Revisit target SDK before publishing.

## Integration roadmap
1. Audit website auth and role contracts; use the same authorized backend identity.
2. Implement secure session storage and native login/registration without embedding
   service-role keys or bypassing server authorization.
3. Native student, teacher, learning content, exam, and result screens.
4. Server-authoritative timed exams and authorized PDF access.
5. Notifications, accessibility, offline public content cache, signed release pipeline.

Keep production changes isolated until cross-client integration is verified.
