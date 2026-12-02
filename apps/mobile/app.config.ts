import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "HabitFlow",
  slug: "habitflow",
  version: "1.0.0",
  scheme: "habitflow",
  icon: "./assets/icon.png",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  platforms: ["android"],
  // New Architecture and Android edge-to-edge are always enabled by default in Expo SDK 55
  android: {
    package: "tech.habitflow.app",
    // Edge-to-edge is always enabled by default in Expo SDK 55 (Android 15+)
    permissions: [
      "RECORD_AUDIO",
      "POST_NOTIFICATIONS",
      "VIBRATE",
      "READ_SMS",
      "RECEIVE_SMS",
      "USE_BIOMETRIC",
      "USE_FINGERPRINT",
      "CAMERA",
    ],
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#0b0d0e",
    },
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: false,
        data: [
          {
            scheme: "habitflow",
            host: "auth",
            pathPrefix: "/reset-password",
          },
          {
            scheme: "habitflow",
            host: "auth",
            pathPrefix: "/callback",
          },
          {
            scheme: "habitflow",
            host: "daily-brief",
          },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "expo-sqlite",
    "expo-secure-store",
    "expo-web-browser",
    "@react-native-google-signin/google-signin",
    "expo-audio",
    "expo-notifications",
    "expo-local-authentication",
    "expo-image-picker",
    "./plugins/withAndroidCapturePermissions",
    "./plugins/withAndroidHealthConnect",
    "./plugins/withAndroidReleaseSigning",
    [
      "react-native-android-widget",
      {
        widgets: [
          {
            name: "HabitsWidget",
            label: "HabitFlow Habits",
            description: "Track and check off today's habits from your home screen",
            minWidth: "250dp",
            minHeight: "180dp",
            targetCellWidth: 4,
            targetCellHeight: 3,
            resizeMode: "horizontal|vertical",
            widgetFeatures: "reconfigurable",
            updatePeriodMillis: 1800000,
          },
          {
            name: "SafeSpendWidget",
            label: "HabitFlow Safe Spend",
            description: "See your daily safe-to-spend budget at a glance",
            minWidth: "180dp",
            minHeight: "110dp",
            targetCellWidth: 3,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            widgetFeatures: "reconfigurable",
            updatePeriodMillis: 1800000,
          },
          {
            name: "QuickCaptureWidget",
            label: "HabitFlow Quick Capture",
            description: "Capture an expense, habit, or voice note in one tap",
            minWidth: "180dp",
            minHeight: "110dp",
            targetCellWidth: 3,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            widgetFeatures: "reconfigurable",
            updatePeriodMillis: 1800000,
          },
          {
            name: "QuickExpenseWidget",
            label: "HabitFlow Quick Expense",
            description: "Log preset ₹50/₹100/₹200/₹500 expenses in one tap",
            minWidth: "250dp",
            minHeight: "120dp",
            targetCellWidth: 4,
            targetCellHeight: 2,
            resizeMode: "horizontal|vertical",
            widgetFeatures: "reconfigurable",
            updatePeriodMillis: 1800000,
          },
        ],
      },
    ],
  ],
  updates: {
    fallbackToCacheTimeout: 0,
    checkAutomatically: "ON_LOAD",
  },
  runtimeVersion: {
    policy: "appVersion",
  },
  experiments: {
    typedRoutes: true,
  },
});
