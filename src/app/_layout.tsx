import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect } from "react";
import "../../global.css";
import { useAppStore } from "../store/useAppStore";
import { useKitchenStore } from "../store/useKitchenStore";
import { useThemeColors } from "../theme/useThemeColors";

export default function RootLayout() {
  const theme = useAppStore((s) => s.theme);
  const hydrate = useKitchenStore((s) => s.hydrate);
  const colors = useThemeColors();
  const { setColorScheme } = useColorScheme();
  const isDark = theme === "dark";

  useEffect(() => {
    setColorScheme(theme);
  }, [theme, setColorScheme]);

  useEffect(() => {
    hydrate().catch(() => {
      // Prevent unhandled rejection if local storage initialization is interrupted
    });
  }, [hydrate]);

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="recipe/[id]"
          options={{
            headerShown: true,
            title: "",
            headerStyle: {
              backgroundColor: colors.card,
            },
            headerTintColor: colors.ink,
          }}
        />
      </Stack>
    </>
  );
}
