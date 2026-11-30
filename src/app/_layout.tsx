import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect } from "react";
import "../../global.css";
import { useAppStore } from "../store/useAppStore";
import { useKitchenStore } from "../store/useKitchenStore";

export default function RootLayout() {
  const theme = useAppStore((s) => s.theme);
  const hydrate = useKitchenStore((s) => s.hydrate);
  const { setColorScheme } = useColorScheme();

  useEffect(() => {
    setColorScheme(theme);
  }, [theme, setColorScheme]);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="recipe/[id]"
          options={{ headerShown: true, title: "" }}
        />
      </Stack>
    </>
  );
}
