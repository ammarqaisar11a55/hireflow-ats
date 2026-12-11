import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun setting(env: String, prop: String, default: String): String =
    System.getenv(env)?.takeIf { it.isNotBlank() }
        ?: localProps.getProperty(prop)?.takeIf { it.isNotBlank() }
        ?: (project.findProperty(prop) as String?)?.takeIf { it.isNotBlank() }
        ?: default

// Release version comes from the tag in CI (HIREFLOW_VERSION_NAME / _CODE); local builds use 1.0.0 (1).
val appVersionName = setting("HIREFLOW_VERSION_NAME", "hireflow.versionName", "1.0.0")
val appVersionCode = setting("HIREFLOW_VERSION_CODE", "hireflow.versionCode", "10000").toInt()

// The one backend both clients share. Cleartext HTTP is permitted only when this points at a local
// development host; a build for a deployed backend gets the HTTPS-only network security config.
val apiBaseUrl = setting("HIREFLOW_API_BASE_URL", "hireflow.apiBaseUrl", "http://10.0.2.2:4000/api/v1/")
val localBackend = Regex("^http://(10\\.0\\.2\\.2|localhost|127\\.0\\.0\\.1)(:\\d+)?/").containsMatchIn(apiBaseUrl)
// A build for a deployed backend can still allow a laptop server on the same Wi-Fi (plain http to private
// addresses only, chosen in the app) when HIREFLOW_ALLOW_LAN_HTTP=true: a fallback for offline demos.
val allowLanHttp = localBackend || setting("HIREFLOW_ALLOW_LAN_HTTP", "hireflow.allowLanHttp", "false").toBoolean()

android {
    namespace = "com.hireflow.ats"
    compileSdk = 35

    defaultConfig {
        // The application ID never changes: in-place upgrades depend on it.
        applicationId = "com.hireflow.ats"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
        // Builds for local testing may connect over plain http to private-network servers chosen in the
        // app (the app itself refuses http to anything else); builds for a deployed https backend never do.
        buildConfigField("boolean", "ALLOW_LAN_HTTP", allowLanHttp.toString())
        manifestPlaceholders["networkSecurityConfig"] =
            if (allowLanHttp) "@xml/network_security_config_local" else "@xml/network_security_config"
        // GitHub repository the updater reads stable releases from (configured, never hardcoded per version).
        buildConfigField("String", "UPDATE_OWNER", "\"${setting("HIREFLOW_UPDATE_OWNER", "hireflow.update.owner", "ammarqaisar11a55")}\"")
        buildConfigField("String", "UPDATE_REPO", "\"${setting("HIREFLOW_UPDATE_REPO", "hireflow.update.repo", "hireflow-ats")}\"")
    }

    signingConfigs {
        create("release") {
            // Supplied only by the release workflow from GitHub Actions secrets. Never committed.
            val ks = System.getenv("HIREFLOW_KEYSTORE_FILE")
            if (!ks.isNullOrBlank()) {
                storeFile = file(ks)
                storePassword = System.getenv("HIREFLOW_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("HIREFLOW_KEY_ALIAS")
                keyPassword = System.getenv("HIREFLOW_KEY_PASSWORD")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isDebuggable = true
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            val release = signingConfigs.getByName("release")
            signingConfig = if (release.storeFile != null) release else null
        }
    }

    // One universal APK (all ABIs, all densities) for GitHub Releases.
    splits { abi { isEnable = false } }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
    testOptions { unitTests.isReturnDefaultValues = true }
    lint {
        abortOnError = true
        warningsAsErrors = false
        checkDependencies = false
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "OldTargetApi")
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons)
    implementation(libs.androidx.compose.animation)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.process)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.work.runtime)
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.hilt.navigation.compose)
    implementation(libs.hilt.work)
    ksp(libs.hilt.androidx.compiler)
    implementation(libs.retrofit)
    implementation(libs.retrofit.serialization)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.coil.compose)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.biometric)
    debugImplementation(libs.androidx.compose.ui.tooling)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.turbine)
}
