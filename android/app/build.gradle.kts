plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.app.player"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.app.player"
        minSdk = 23
        targetSdk = 35
        versionCode = System.getenv("GITHUB_RUN_NUMBER")?.toInt() ?: 1
        versionName = "1.0.${System.getenv("GITHUB_RUN_NUMBER") ?: "0"}" // uguale al tag della release
        // Indirizzo del sito Vercel, passato con -PapiUrl=...
        val site = providers.gradleProperty("apiUrl").getOrElse("").trim().removeSuffix("/")
        buildConfigField("String", "API_URL", "\"${if (site.isEmpty() || "://" in site) site else "https://$site"}\"")
    }
    // shortcut: chiave di prova nel repository, così gli aggiornamenti si installano sopra senza perdere il codice.
    // Prima di distribuire l'app serve una chiave privata vera.
    signingConfigs.getByName("debug") {
        storeFile = file("debug.keystore")
        storePassword = "android"
        keyAlias = "androiddebugkey"
        keyPassword = "android"
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("androidx.media3:media3-exoplayer:1.5.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.5.1")
    implementation("androidx.media3:media3-ui:1.5.1")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("com.google.zxing:core:3.5.3") // QR code
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303") // org.json di Android nei test sul computer
}
