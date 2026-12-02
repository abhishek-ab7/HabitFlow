const { withAppBuildGradle } = require("@expo/config-plugins");

const RELEASE_SIGNING_BLOCK = `        release {
            def ksPath = System.getenv('HABITFLOW_KEYSTORE_PATH')
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv('HABITFLOW_STORE_PASSWORD')
                keyAlias System.getenv('HABITFLOW_KEY_ALIAS')
                keyPassword System.getenv('HABITFLOW_KEY_PASSWORD')
            }
        }`;

function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes("HABITFLOW_KEYSTORE_PATH")) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*\r?\n\s*debug\s*\{[\s\S]*?\r?\n\s*\})/,
        `$1\n${RELEASE_SIGNING_BLOCK}`
      );
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\r?\n\s*release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        "$1signingConfig System.getenv('HABITFLOW_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug"
      );
      modConfig.modResults.contents = contents;
    }

    return modConfig;
  });
}

module.exports = withAndroidReleaseSigning;
