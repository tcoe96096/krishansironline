plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "online.krishansir.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "online.krishansir.app"
        minSdk = 23
        targetSdk = 35
        versionCode = providers.gradleProperty("ksolVersionCode").orNull?.toInt() ?: 2
        versionName = providers.gradleProperty("ksolVersionName").orNull ?: "0.2.0"
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin { jvmToolchain(17) }
dependencies {
    implementation(project(":shared"))
    implementation("androidx.core:core:1.15.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("org.jetbrains.compose.runtime:runtime:1.9.3")
}
