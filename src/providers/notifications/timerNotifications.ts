import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export const COOKING_TIMER_CHANNEL_ID = "cooking-timer";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureTimerNotificationReady(): Promise<boolean> {
  if (Platform.OS === "web") {
    return false;
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(
        COOKING_TIMER_CHANNEL_ID,
        {
          name: "Cooking Timer",
          importance: Notifications.AndroidImportance.MAX,
          sound: "default",
          vibrationPattern: [0, 500, 250, 500],
          enableVibrate: true,
          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility.PUBLIC,
        },
      );
    }

    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === "granted") {
      return true;
    }

    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(requested.granted || requested.status === "granted");
  } catch {
    return false;
  }
}

export async function scheduleCookingTimerNotification(params: {
  seconds: number;
  title: string;
  body: string;
}): Promise<string | null> {
  if (Platform.OS === "web") {
    return null;
  }

  try {
    const ready = await ensureTimerNotificationReady();
    if (!ready) {
      return null;
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: "default",
        ...(Platform.OS === "ios"
          ? { interruptionLevel: "timeSensitive" as const }
          : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(params.seconds)),
        channelId: COOKING_TIMER_CHANNEL_ID,
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelCookingTimerNotification(
  notificationId: string | null,
): Promise<void> {
  if (!notificationId || Platform.OS === "web") {
    return;
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore if notification already fired or was removed
  }
}
