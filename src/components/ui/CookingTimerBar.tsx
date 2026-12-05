import { Ionicons } from "@expo/vector-icons";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Platform, Text, Vibration, View } from "react-native";
import { translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useThemeColors } from "../../theme/useThemeColors";
import { AnimatedPressable } from "../AnimatedPressable";
import { AppButton } from "./AppButton";
import { AppCard } from "./AppCard";
import { Badge } from "./Badge";

const ALARM_SOUND = require("../../../assets/sounds/timer-alarm.wav");

export interface TimerExternalStart {
  minutes: number;
  triggerKey: number;
}

export interface CookingTimerBarProps {
  externalStart?: TimerExternalStart | null;
  cookMinutes?: number;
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
  className,
}: CookingTimerBarProps) {
  const locale = useAppStore((s) => s.locale);
  const colors = useThemeColors();
  const player = useAudioPlayer(ALARM_SOUND);

  const safeCookMinutes =
    typeof cookMinutes === "number" && Number.isFinite(cookMinutes) && cookMinutes > 0
      ? cookMinutes
      : 15;
  const maxSeconds = Math.max(1, Math.round(safeCookMinutes * 4)) * 60;
  const defaultSeconds = Math.min(10 * 60, maxSeconds);

  const [initialSeconds, setInitialSeconds] = useState(defaultSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState(defaultSeconds);
  const [running, setRunning] = useState(false);
  const [isAlarmRinging, setIsAlarmRinging] = useState(false);

  const iosVibrateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const alarmActiveRef = useRef(false);
  const pulseOpacity = useRef(new Animated.Value(1)).current;

  const isDecrementDisabled = remainingSeconds <= MIN_TIMER_SECONDS;
  const isIncrementDisabled = remainingSeconds >= maxSeconds;

  // Ensure kitchen alarm can ring even when iOS silent switch is enabled
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
      // Ignore on unsupported runtimes
    });
  }, []);

  // Clamp existing timer values if cookMinutes / maxSeconds shrinks
  useEffect(() => {
    setInitialSeconds((prev) => Math.min(prev, maxSeconds));
    setRemainingSeconds((prev) => Math.min(prev, maxSeconds));
  }, [maxSeconds]);

  const stopVibration = useCallback(() => {
    if (iosVibrateIntervalRef.current) {
      clearInterval(iosVibrateIntervalRef.current);
      iosVibrateIntervalRef.current = null;
    }
    Vibration.cancel();
  }, []);

  const stopAudio = useCallback(() => {
    try {
      player.loop = false;
      player.pause();
      player.seekTo(0).catch(() => {});
    } catch {
      // Ignore if native player is already released
    }
  }, [player]);

  const stopAlarm = useCallback(() => {
    alarmActiveRef.current = false;
    stopVibration();
    stopAudio();
    setIsAlarmRinging(false);
  }, [stopAudio, stopVibration]);

  // Continuous chime audio + vibration loop & pulsing animation while alarm is ringing
  useEffect(() => {
    if (!isAlarmRinging) {
      alarmActiveRef.current = false;
      stopVibration();
      stopAudio();
      pulseOpacity.setValue(1);
      return;
    }

    alarmActiveRef.current = true;

    // Start looping kitchen chime
    setAudioModeAsync({ playsInSilentMode: true })
      .catch(() => {})
      .finally(() => {
        if (!alarmActiveRef.current) return;
        try {
          player.loop = true;
          player
            .seekTo(0)
            .catch(() => {})
            .finally(() => {
              if (!alarmActiveRef.current) return;
              try {
                player.play();
              } catch {
                // Ignore playback failures on unsupported devices
              }
            });
        } catch {
          // Ignore if native player is unavailable
        }
      });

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
      stopAudio();
    };
  }, [isAlarmRinging, player, pulseOpacity, stopAudio, stopVibration]);

  // Cleanup vibration and audio safely on unmount
  useEffect(() => {
    return () => {
      alarmActiveRef.current = false;
      stopVibration();
      stopAudio();
    };
  }, [stopAudio, stopVibration]);

  // External start from recipe step duration chip (clamped to maxSeconds)
  useEffect(() => {
    if (!externalStart || externalStart.minutes <= 0) return;
    stopAlarm();
    const secs = Math.min(maxSeconds, Math.round(externalStart.minutes * 60));
    setInitialSeconds(secs);
    setRemainingSeconds(secs);
    setRunning(true);
  }, [externalStart, maxSeconds, stopAlarm]);

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setRunning(false);
          setIsAlarmRinging(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [running]);

  const handleToggleRunning = () => {
    if (isAlarmRinging) {
      stopAlarm();
      return;
    }
    if (remainingSeconds <= 0) {
      setRemainingSeconds(Math.min(initialSeconds, maxSeconds));
      setRunning(true);
      return;
    }
    setRunning((prev) => !prev);
  };

  const handleReset = () => {
    stopAlarm();
    setRunning(false);
    setRemainingSeconds(Math.min(initialSeconds, maxSeconds));
  };

  const handleNudge = (deltaMinutes: number) => {
    if (deltaMinutes < 0 && isDecrementDisabled) return;
    if (deltaMinutes > 0 && isIncrementDisabled) return;
    stopAlarm();
    const deltaSecs = deltaMinutes * 60;
    setRemainingSeconds((prev) => {
      const next = Math.max(
        MIN_TIMER_SECONDS,
        Math.min(maxSeconds, prev + deltaSecs),
      );
      if (!running) {
        setInitialSeconds(next);
      }
      return next;
    });
  };

  const handleSelectPreset = (minutes: number) => {
    stopAlarm();
    const secs = Math.min(maxSeconds, minutes * 60);
    setRunning(false);
    setInitialSeconds(secs);
    setRemainingSeconds(secs);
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
            <Ionicons
              name="notifications"
              size={20}
              color={colors.onAccent}
            />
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
            !exceedsMax &&
            !running &&
            !isAlarmRinging &&
            initialSeconds === presetSecs;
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
