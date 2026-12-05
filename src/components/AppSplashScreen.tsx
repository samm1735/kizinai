import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import { APP_CONFIG } from "../config/app.config";
import { useThemeColors } from "../theme/useThemeColors";

export interface AppSplashScreenProps {
  ready: boolean;
}

const MIN_DISPLAY_MS = 700;
const FADE_DURATION_MS = 350;

export function AppSplashScreen({ ready }: AppSplashScreenProps) {
  const colors = useThemeColors();

  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;
  const hasStartedFade = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, MIN_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || !minTimeElapsed || hasStartedFade.current) return;
    hasStartedFade.current = true;

    Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_DURATION_MS,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setDismissed(true);
      }
    });
  }, [ready, minTimeElapsed, opacity]);

  if (dismissed) return null;

  return (
    <Animated.View
      pointerEvents={ready && minTimeElapsed ? "none" : "auto"}
      style={[StyleSheet.absoluteFill, { opacity, zIndex: 50 }]}
      className="bg-canvas items-center justify-center px-8 gap-5"
    >
      <View className="w-20 h-20 rounded-3xl bg-primary items-center justify-center">
        <Ionicons name="restaurant" size={40} color={colors.onPrimary} />
      </View>

      <View className="items-center gap-2">
        <Text className="text-3xl font-extrabold text-ink text-center">
          {APP_CONFIG.appName}
        </Text>
        <Text
          className="text-3xl text-primary text-center"
          style={{
            fontFamily: Platform.select({
              ios: "Noteworthy-Bold",
              android: "cursive",
              default: "serif",
            }),
            fontStyle: "italic",
          }}
        >
          {APP_CONFIG.splashMotto}
        </Text>
      </View>
    </Animated.View>
  );
}
