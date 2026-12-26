const { AndroidConfig, withAndroidManifest } = require("@expo/config-plugins");

const NOTIFICATION_LISTENER_SERVICE =
  "tech.habitflow.smscapture.HabitFlowNotificationListener";
const SMS_RECEIVER = "tech.habitflow.smscapture.HabitFlowSmsReceiver";
const NOTIFICATION_ACTION_RECEIVER =
  "tech.habitflow.smscapture.NotificationActionReceiver";
const HEADLESS_ACTION_SERVICE =
  "tech.habitflow.smscapture.HabitFlowHeadlessActionService";
const POMODORO_FOREGROUND_SERVICE =
  "tech.habitflow.smscapture.PomodoroForegroundService";
const SHARE_MIME_TYPES = ["text/plain", "image/*"];

function ensureNotificationListenerService(mainApplication) {
  mainApplication.service = mainApplication.service ?? [];
  const exists = mainApplication.service.some(
    (entry) => entry.$?.["android:name"] === NOTIFICATION_LISTENER_SERVICE
  );
  if (exists) {
    return;
  }

  mainApplication.service.push({
    $: {
      "android:name": NOTIFICATION_LISTENER_SERVICE,
      "android:exported": "true",
      "android:permission": "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE",
    },
    "intent-filter": [
      {
        action: [
          {
            $: {
              "android:name":
                "android.service.notification.NotificationListenerService",
            },
          },
        ],
      },
    ],
  });
}

function ensureSmsReceiver(mainApplication) {
  mainApplication.receiver = mainApplication.receiver ?? [];
  const exists = mainApplication.receiver.some(
    (entry) => entry.$?.["android:name"] === SMS_RECEIVER
  );
  if (exists) {
    return;
  }

  mainApplication.receiver.push({
    $: {
      "android:name": SMS_RECEIVER,
      "android:exported": "true",
      "android:permission": "android.permission.BROADCAST_SMS",
    },
    "intent-filter": [
      {
        action: [
          {
            $: {
              "android:name": "android.provider.Telephony.SMS_RECEIVED",
            },
          },
        ],
      },
    ],
  });
}

function ensureShareIntentFilters(mainActivity) {
  mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];

  for (const mimeType of SHARE_MIME_TYPES) {
    const exists = mainActivity["intent-filter"].some((filter) => {
      const hasSendAction = (filter.action ?? []).some(
        (action) => action.$?.["android:name"] === "android.intent.action.SEND"
      );
      const hasMimeType = (filter.data ?? []).some(
        (data) => data.$?.["android:mimeType"] === mimeType
      );
      return hasSendAction && hasMimeType;
    });

    if (!exists) {
      mainActivity["intent-filter"].push({
        action: [{ $: { "android:name": "android.intent.action.SEND" } }],
        category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
        data: [{ $: { "android:mimeType": mimeType } }],
      });
    }
  }

  const hasSendMultipleImages = mainActivity["intent-filter"].some((filter) => {
    const hasSendMultipleAction = (filter.action ?? []).some(
      (action) => action.$?.["android:name"] === "android.intent.action.SEND_MULTIPLE"
    );
    const hasImageMimeType = (filter.data ?? []).some(
      (data) => data.$?.["android:mimeType"] === "image/*"
    );
    return hasSendMultipleAction && hasImageMimeType;
  });

  if (!hasSendMultipleImages) {
    mainActivity["intent-filter"].push({
      action: [{ $: { "android:name": "android.intent.action.SEND_MULTIPLE" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "image/*" } }],
    });
  }
}

function ensureAutomationComponents(mainApplication) {
  mainApplication.receiver = mainApplication.receiver ?? [];
  if (
    !mainApplication.receiver.some(
      (entry) => entry.$?.["android:name"] === NOTIFICATION_ACTION_RECEIVER
    )
  ) {
    mainApplication.receiver.push({
      $: {
        "android:name": NOTIFICATION_ACTION_RECEIVER,
        "android:exported": "false",
      },
    });
  }

  mainApplication.service = mainApplication.service ?? [];
  if (
    !mainApplication.service.some(
      (entry) => entry.$?.["android:name"] === HEADLESS_ACTION_SERVICE
    )
  ) {
    mainApplication.service.push({
      $: {
        "android:name": HEADLESS_ACTION_SERVICE,
        "android:exported": "false",
      },
    });
  }

  if (
    !mainApplication.service.some(
      (entry) => entry.$?.["android:name"] === POMODORO_FOREGROUND_SERVICE
    )
  ) {
    mainApplication.service.push({
      $: {
        "android:name": POMODORO_FOREGROUND_SERVICE,
        "android:exported": "false",
        "android:foregroundServiceType": "specialUse",
      },
      property: [
        {
          $: {
            "android:name": "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE",
            "android:value": "pomodoro_timer",
          },
        },
      ],
    });
  }
}

/**
 * Android-only Expo Config Plugin for personal sideload SMS, Notification Listener,
 * Share Sheet capture, and background notification automation.
 */
function withAndroidCapturePermissions(config) {
  return withAndroidManifest(config, (modConfig) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(
      modConfig.modResults
    );
    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(
      modConfig.modResults
    );

    ensureNotificationListenerService(mainApplication);
    ensureSmsReceiver(mainApplication);
    ensureAutomationComponents(mainApplication);
    ensureShareIntentFilters(mainActivity);

    return modConfig;
  });
}

module.exports = withAndroidCapturePermissions;
