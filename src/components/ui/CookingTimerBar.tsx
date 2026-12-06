import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  AppState,
  Platform,
  Text,
  Vibration,
  View,
} from "react-native";
import { translate } from "../../i18n";
import {
  cancelCookingTimerNotification,
  ensureTimerNotificationReady,
  scheduleCookingTimerNotification,
} from "../../providers/notifications/timerNotifications";
import { useAppStore } from "../../store/useAppStore";
import { useThemeColors } from "../../theme/useThemeColors";
import { AnimatedPressable } from "../AnimatedPressable";
import { AppButton } from "./AppButton";
import { AppCard } from "./AppCard";
import { Badge } from "./Badge";

export interface TimerExternalStart {
  minutes: number;
  triggerKey: number;
}

export interface CookingTimerBarProps {
  externalStart?: TimerExternalStart | null;
  cookMinutes?: number;
  recipeTitle?: string;
  className?: string;
}

const PRESET_MINUTES = [5, 10, 15, 20] as const;
const MIN_TIMER_SECONDS = 60;

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CookingTimerBar({
  externalStart,
  cookMinutes = 15,
  recipeTitle,
  className,
}: CookingTimerBarProps) {
  const locale = useAppStore((s) => s.locale);
  const colors = useThemeColors();

  const safeCookMinutes =
    typeof cookMinutes === "number" &&
    Number.isFinite(cookMinutes) &&
    cookMinutes > 0
      ? cookMinutes
      : 15;
  const maxSeconds = Math.max(1, Math.round(safeCookMinutes * 4)) * 60;
  const defaultSeconds = Math.min(10 * 60, maxSeconds);

  const [initialSeconds, setInitialSeconds] = useState(defaultSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState(defaultSeconds);
  const [running, setRunning] = useState(false);
  const [isAlarmRinging, setIsAlarmRinging] = useState(false);

  const scheduledNotificationIdRef = useRef<string | null>(null);
  const scheduleRequestSeqRef = useRef(0);
  const endTimestampRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const iosVibrateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const alarmActiveRef = useRef(false);
  const pulseOpacity = useRef(new Animated.Value(1)).current;

  const isDecrementDisabled = remainingSeconds <= MIN_TIMER_SECONDS;
  const isIncrementDisabled = remainingSeconds >= maxSeconds;

  const stopVibration = useCallback(() => {
    if (iosVibrateIntervalRef.current) {
      clearInterval(iosVibrateIntervalRef.current);
      iosVibrateIntervalRef.current = null;
    }
    Vibration.cancel();
  }, []);

  const cancelPendingNotification = useCallback(() => {
    scheduleRequestSeqRef.current += 1;
    const id = scheduledNotificationIdRef.current;
    scheduledNotificationIdRef.current = null;
    if (id) {
      cancelCookingTimerNotification(id).catch(() => {});
    }
  }, []);

  const scheduleForSeconds = useCallback(
    async (seconds: number) => {
      const seq = ++scheduleRequestSeqRef.current;
      const priorId = scheduledNotificationIdRef.current;
      scheduledNotificationIdRef.current = null;
      if (priorId) {
        await cancelCookingTimerNotification(priorId);
      }
      if (seq !== scheduleRequestSeqRef.current) return;

      const ready = await ensureTimerNotificationReady();
      if (!ready || seq !== scheduleRequestSeqRef.current) return;

      const title = translate(locale, "common", "timer.notificationTitle");
      const trimmedRecipe = recipeTitle?.trim();
      const body = trimmedRecipe
        ? translate(locale, "common", "timer.notificationBodyNamed", {
            recipeTitle: trimmedRecipe,
          })
        : translate(locale, "common", "timer.notificationBodyDefault");

      const newId = await scheduleCookingTimerNotification({
        seconds,
        title,
        body,
      });

      if (seq !== scheduleRequestSeqRef.current) {
        if (newId) {
          await cancelCookingTimerNotification(newId);
        }
        return;
      }

      scheduledNotificationIdRef.current = newId;
    },
    [locale, recipeTitle],
  );

  const stopAlarm = useCallback(() => {
    alarmActiveRef.current = false;
    stopVibration();
    cancelPendingNotification();
    setIsAlarmRinging(false);
  }, [cancelPendingNotification, stopVibration]);

  const syncFromWallClock = useCallback(() => {
    if (!runningRef.current || endTimestampRef.current === null) return;
    const secsLeft = Math.ceil((endTimestampRef.current - Date.now()) / 1000);
    if (secsLeft <= 0) {
      endTimestampRef.current = null;
      runningRef.current = false;
      scheduledNotificationIdRef.current = null;
      setRunning(false);
      setRemainingSeconds(0);
      setIsAlarmRinging(true);
    } else {
      setRemainingSeconds(secsLeft);
    }
  }, []);

  // Clamp existing timer values if cookMinutes / maxSeconds shrinks
  useEffect(() => {
    setInitialSeconds((prev) => Math.min(prev, maxSeconds));
    setRemainingSeconds((prev) => Math.min(prev, maxSeconds));
    if (runningRef.current && endTimestampRef.current !== null) {
      const maxEnd = Date.now() + maxSeconds * 1000;
      if (endTimestampRef.current > maxEnd) {
        endTimestampRef.current = maxEnd;
        scheduleForSeconds(maxSeconds).catch(() => {});
      }
    }
  }, [maxSeconds, scheduleForSeconds]);

  // Continuous vibration loop & pulsing visual alarm banner while ringing in foreground
  useEffect(() => {
    if (!isAlarmRinging) {
      alarmActiveRef.current = false;
      stopVibration();
      pulseOpacity.setValue(1);
      return;
    }

    alarmActiveRef.current = true;

    if (Platform.OS === "android") {
      Vibration.vibrate([0, 600, 300], true);
    } else {
      Vibration.vibrate();
      iosVibrateIntervalRef.current = setInterval(() => {
        Vibration.vibrate();
      }, 1000);
    }

    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseOpacity, {
          toValue: 0.62,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
      ]),
    );
    pulseAnim.start();

    return () => {
      alarmActiveRef.current = false;
      pulseAnim.stop();
      stopVibration();
    };
  }, [isAlarmRinging, pulseOpacity, stopVibration]);

  // Keep wall-clock countdown accurate across app backgrounding / lock screen
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        syncFromWallClock();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [syncFromWallClock]);

  // Cleanup vibration on unmount; cancel notification ONLY if paused/reset (keep alive while running)
  useEffect(() => {
    return () => {
      alarmActiveRef.current = false;
      stopVibration();
      if (!runningRef.current) {
        cancelPendingNotification();
      }
    };
  }, [cancelPendingNotification, stopVibration]);

  // External start from recipe step duration chip (clamped to maxSeconds)
  useEffect(() => {
    if (!externalStart || externalStart.minutes <= 0) return;
    alarmActiveRef.current = false;
    stopVibration();
    setIsAlarmRinging(false);

    const secs = Math.min(maxSeconds, Math.round(externalStart.minutes * 60));
    setInitialSeconds(secs);
    setRemainingSeconds(secs);
    endTimestampRef.current = Date.now() + secs * 1000;
    runningRef.current = true;
    setRunning(true);
    scheduleForSeconds(secs).catch(() => {});
  }, [externalStart, maxSeconds, scheduleForSeconds, stopVibration]);

  // Wall-clock foreground tick
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      syncFromWallClock();
    }, 500);

    return () => clearInterval(interval);
  }, [running, syncFromWallClock]);

  const handleToggleRunning = () => {
    if (isAlarmRinging) {
      stopAlarm();
      return;
    }

    if (runningRef.current) {
      // Pause
      const secsLeft =
        endTimestampRef.current !== null
          ? Math.max(
              1,
              Math.ceil((endTimestampRef.current - Date.now()) / 1000),
            )
          : remainingSeconds;
      endTimestampRef.current = null;
      runningRef.current = false;
      setRunning(false);
      setRemainingSeconds(secsLeft);
      cancelPendingNotification();
      return;
    }

    // Start
    const startSecs =
      remainingSeconds <= 0
        ? Math.min(initialSeconds, maxSeconds)
        : remainingSeconds;
    setRemainingSeconds(startSecs);
    endTimestampRef.current = Date.now() + startSecs * 1000;
    runningRef.current = true;
    setRunning(true);
    scheduleForSeconds(startSecs).catch(() => {});
  };

  const handleReset = () => {
    stopAlarm();
    endTimestampRef.current = null;
    runningRef.current = false;
    setRunning(false);
    setRemainingSeconds(Math.min(initialSeconds, maxSeconds));
  };

  const handleNudge = (deltaMinutes: number) => {
    if (deltaMinutes < 0 && isDecrementDisabled) return;
    if (deltaMinutes > 0 && isIncrementDisabled) return;

    if (isAlarmRinging) {
      stopAlarm();
    }

    const currentSecs =
      runningRef.current && endTimestampRef.current !== null
        ? Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000))
        : remainingSeconds;
    const next = Math.max(
      MIN_TIMER_SECONDS,
      Math.min(maxSeconds, currentSecs + deltaMinutes * 60),
    );
    setRemainingSeconds(next);

    if (runningRef.current) {
      endTimestampRef.current = Date.now() + next * 1000;
      scheduleForSeconds(next).catch(() => {});
    } else {
      setInitialSeconds(next);
    }
  };

  const handleSelectPreset = (minutes: number) => {
    if (isAlarmRinging) {
      stopAlarm();
    }

    const secs = Math.min(maxSeconds, minutes * 60);
    setInitialSeconds(secs);
    setRemainingSeconds(secs);

    if (runningRef.current) {
      endTimestampRef.current = Date.now() + secs * 1000;
      scheduleForSeconds(secs).catch(() => {});
    } else {
      endTimestampRef.current = null;
      cancelPendingNotification();
    }
  };

  return (
    <AppCard
      className={`gap-3 ${isAlarmRinging ? "border-danger" : ""} ${className ?? ""}`}
    >
      {/* Prominent Pulsing Alarm Banner when 00:00 is reached */}
      {isAlarmRinging && (
        <Animated.View
          style={{ opacity: pulseOpacity }}
          className="bg-danger rounded-2xl p-3.5 gap-3"
        >
          <View className="flex-row items-center justify-center gap-2">
            <Ionicons name="notifications" size={20} color={colors.onAccent} />
            <Text className="text-base font-extrabold text-on-accent text-center">
              {translate(locale, "common", "timer.timesUp")}
            </Text>
          </View>

          <AppButton
            label={translate(locale, "common", "timer.stopAlarm")}
            onPress={stopAlarm}
            icon="stop-circle-outline"
            variant="secondary"
            size="md"
            fullWidth
          />
        </Animated.View>
      )}

      {/* Header Row: Title + Countdown + Nudge Controls */}
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <View
            className={`w-8 h-8 rounded-full items-center justify-center ${
              isAlarmRinging ? "bg-accent-soft" : "bg-primary-soft"
            }`}
          >
            <Ionicons
              name={isAlarmRinging ? "notifications-outline" : "timer-outline"}
              size={17}
              color={isAlarmRinging ? colors.danger : colors.primary}
            />
          </View>
          <View>
            <Text className="text-xs font-bold uppercase tracking-wider text-muted">
              {translate(locale, "common", "timer.title")}
            </Text>
            <Text
              className={`text-2xl font-extrabold leading-7 ${
                isAlarmRinging ? "text-danger" : "text-ink"
              }`}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {formatSeconds(remainingSeconds)}
            </Text>
          </View>
        </View>

        {isAlarmRinging ? (
          <Badge
            label={translate(locale, "common", "timer.timesUp")}
            icon="notifications-outline"
            variant="warning"
            size="md"
          />
        ) : (
          <View className="flex-row items-center gap-1.5">
            <AnimatedPressable
              onPress={() => handleNudge(-1)}
              disabled={isDecrementDisabled}
              accessibilityState={{ disabled: isDecrementDisabled }}
              className={`px-2.5 py-1.5 rounded-lg border ${
                isDecrementDisabled
                  ? "bg-surface/60 border-border/50"
                  : "bg-surface border-border"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  isDecrementDisabled ? "text-muted" : "text-ink"
                }`}
              >
                -1m
              </Text>
            </AnimatedPressable>
            <AnimatedPressable
              onPress={() => handleNudge(1)}
              disabled={isIncrementDisabled}
              accessibilityState={{ disabled: isIncrementDisabled }}
              className={`px-2.5 py-1.5 rounded-lg border ${
                isIncrementDisabled
                  ? "bg-surface/60 border-border/50"
                  : "bg-surface border-border"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  isIncrementDisabled ? "text-muted" : "text-ink"
                }`}
              >
                +1m
              </Text>
            </AnimatedPressable>
          </View>
        )}
      </View>

      {/* Presets Row */}
      <View className="flex-row items-center gap-2">
        {PRESET_MINUTES.map((mins) => {
          const presetSecs = mins * 60;
          const exceedsMax = presetSecs > maxSeconds;
          const active =
            !exceedsMax && !isAlarmRinging && initialSeconds === presetSecs;
          return (
            <AnimatedPressable
              key={mins}
              onPress={() => handleSelectPreset(mins)}
              disabled={exceedsMax}
              accessibilityState={{ disabled: exceedsMax }}
              className={`flex-1 py-1.5 rounded-xl border items-center ${
                active
                  ? "bg-primary-soft border-primary/40"
                  : exceedsMax
                    ? "bg-surface/60 border-border/50"
                    : "bg-surface border-border"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  active ? "text-primary" : "text-muted"
                }`}
              >
                {mins}m
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Controls Row */}
      <View className="flex-row items-center gap-2">
        <AppButton
          label={
            isAlarmRinging
              ? translate(locale, "common", "timer.stopAlarm")
              : running
                ? translate(locale, "common", "timer.pause")
                : translate(locale, "common", "timer.start")
          }
          onPress={handleToggleRunning}
          icon={
            isAlarmRinging
              ? "stop-circle-outline"
              : running
                ? "pause"
                : "play"
          }
          variant={isAlarmRinging ? "accent" : running ? "secondary" : "primary"}
          size="sm"
          className="flex-1"
        />
        <AppButton
          label={translate(locale, "common", "timer.reset")}
          onPress={handleReset}
          icon="refresh-outline"
          variant="secondary"
          size="sm"
        />
      </View>
    </AppCard>
  );
}
