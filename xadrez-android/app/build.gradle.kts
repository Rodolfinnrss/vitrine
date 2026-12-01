plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.xadrezvisao"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.xadrezvisao"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        // Chave própria do projeto (não é segredo: serve só para instalar o APK fora da Play Store).
        create("release") {
            storeFile = file("xadrezvisao.keystore")
            storePassword = "xadrezvisao"
            keyAlias = "xadrezvisao"
            keyPassword = "xadrezvisao"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        // O Stockfish é um executável empacotado como "lib*.so": precisa ser extraído
        // para nativeLibraryDir, o único lugar de onde o Android deixa executar binários.
        jniLibs.useLegacyPackaging = true
    }

    testOptions {
        unitTests.all {
            it.maxHeapSize = "2g"
            it.systemProperty("fixtures", project.file("src/test/fixtures").absolutePath)
            // Opcional: caminho de um Stockfish para PC (com a rede nn-*.nnue na mesma pasta) para o teste ponta a ponta.
            it.systemProperty("stockfish", System.getenv("STOCKFISH_BIN") ?: "")
        }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
