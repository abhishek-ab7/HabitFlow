const {
  AndroidConfig,
  withAndroidManifest,
  withGradleProperties,
} = require("@expo/config-plugins");

const HEALTH_CONNECT_PERMISSIONS = [
  "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND",
  "android.permission.health.READ_STEPS",
  "android.permission.health.READ_SLEEP",
  "android.permission.health.READ_WEIGHT",
  "android.permission.health.READ_EXERCISE",
  "android.permission.health.READ_HEALTH_DATA_HISTORY",
  "android.permission.health.WRITE_WEIGHT",
  "android.permission.health.WRITE_EXERCISE",
  "android.permission.health.WRITE_ACTIVE_CALORIES_BURNED",
  "android.permission.health.WRITE_NUTRITION",
  "android.permission.health.WRITE_HYDRATION",
];

const RATIONALE_ACTION = "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE";
const VIEW_USAGE_ACTION = "android.intent.action.VIEW_PERMISSION_USAGE";
const HEALTH_PERMISSIONS_CATEGORY =
  "android.intent.category.HEALTH_PERMISSIONS";
const VIEW_USAGE_ALIAS = "ViewPermissionUsageActivity";
const START_VIEW_USAGE_PERMISSION =
  "android.permission.START_VIEW_PERMISSION_USAGE";

function ensureHealthPermissions(androidManifest) {
  androidManifest["uses-permission"] = androidManifest["uses-permission"] ?? [];
  for (const permission of HEALTH_CONNECT_PERMISSIONS) {
    const exists = androidManifest["uses-permission"].some(
      (entry) => entry.$?.["android:name"] === permission
    );
    if (!exists) {
      androidManifest["uses-permission"].push({
        $: { "android:name": permission },
      });
    }
  }
}

function ensureRationaleIntentFilter(mainActivity) {
  mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];
  const exists = mainActivity["intent-filter"].some((filter) =>
    (filter.action ?? []).some(
      (action) => action.$?.["android:name"] === RATIONALE_ACTION
    )
  );
  if (!exists) {
    mainActivity["intent-filter"].push({
      action: [{ $: { "android:name": RATIONALE_ACTION } }],
    });
  }
}

function ensurePermissionUsageAlias(mainApplication, mainActivity) {
  mainApplication["activity-alias"] = mainApplication["activity-alias"] ?? [];
  const exists = mainApplication["activity-alias"].some(
    (alias) => alias.$?.["android:name"] === VIEW_USAGE_ALIAS
  );
  if (exists) {
    return;
  }

  const targetActivity = mainActivity.$?.["android:name"] || ".MainActivity";
  mainApplication["activity-alias"].push({
    $: {
      "android:name": VIEW_USAGE_ALIAS,
      "android:exported": "true",
      "android:targetActivity": targetActivity,
      "android:permission": START_VIEW_USAGE_PERMISSION,
    },
    "intent-filter": [
      {
        action: [{ $: { "android:name": VIEW_USAGE_ACTION } }],
        category: [{ $: { "android:name": HEALTH_PERMISSIONS_CATEGORY } }],
      },
    ],
  });
}

/**
 * Android-only Expo Config Plugin for Android Health Connect permissions
 * and Android 13 / Android 14+ permission rationale & usage intent filters.
 */
function withHealthConnectMinSdk(config) {
  return withGradleProperties(config, (modConfig) => {
    const key = "android.minSdkVersion";
    const existing = modConfig.modResults.find(
      (item) => item.type === "property" && item.key === key
    );
    if (existing) {
      if (Number(existing.value) < 26) {
        existing.value = "26";
      }
    } else {
      modConfig.modResults.push({ type: "property", key, value: "26" });
    }
    return modConfig;
  });
}

function withAndroidHealthConnect(config) {
  config = withHealthConnectMinSdk(config);
  return withAndroidManifest(config, (modConfig) => {
    const androidManifest = modConfig.modResults.manifest;
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(
      modConfig.modResults
    );
    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(
      modConfig.modResults
    );

    ensureHealthPermissions(androidManifest);
    ensureRationaleIntentFilter(mainActivity);
    ensurePermissionUsageAlias(mainApplication, mainActivity);

    return modConfig;
  });
}

module.exports = withAndroidHealthConnect;
