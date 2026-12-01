import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "HabitFlow",
  slug: "habitflow",
  version: "1.0.0",
  scheme: "habitflow",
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
      backgroundColor: "#0f172a",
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
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "expo-sqlite",
    "expo-secure-store",
    "@react-native-google-signin/google-signin",
    "expo-audio",
    "expo-notifications",
    "expo-local-authentication",
    "expo-image-picker",
    "./plugins/withAndroidCapturePermissions",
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
