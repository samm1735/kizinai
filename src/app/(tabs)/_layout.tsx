import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Pressable, Text } from "react-native";
import { useAppStore } from "../../store/useAppStore";

export default function TabsLayout() {
  const { locale, toggleLocale, theme, t } = useAppStore();
  const isDark = theme === "dark";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: isDark ? "#34d399" : "#1B4332",
        tabBarInactiveTintColor: isDark ? "#94a3b8" : "#64748b",
        tabBarStyle: {
          backgroundColor: isDark ? "#0f172a" : "#ffffff",
          borderTopColor: isDark ? "#1e293b" : "#e2e8f0",
        },
        headerStyle: {
          backgroundColor: isDark ? "#0f172a" : "#ffffff",
        },
        headerTintColor: isDark ? "#f8fafc" : "#0f172a",
        headerRight: () => (
          <Pressable
            onPress={toggleLocale}
            className="mr-4 px-3 py-1 rounded-full bg-brand-surface dark:bg-slate-800 border border-brand-primary/30"
          >
            <Text className="text-xs font-bold text-brand-primary dark:text-emerald-400">
              {locale === "ht" ? "HT → FR" : "FR → HT"}
            </Text>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("common", "tabs.home"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="pantry"
        options={{
          title: t("common", "tabs.pantry"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="basket-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="planner"
        options={{
          title: t("common", "tabs.planner"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="shopping"
        options={{
          title: t("common", "tabs.shopping"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cart-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("common", "tabs.settings"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
