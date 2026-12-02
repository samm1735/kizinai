import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Text, View } from "react-native";
import { AnimatedPressable } from "../../components/AnimatedPressable";
import { SupportedLocale } from "../../config/app.config";
import { translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useThemeColors } from "../../theme/useThemeColors";

const LOCALE_SEGMENTS: Array<{ code: SupportedLocale; label: string }> = [
  { code: "ht", label: "HT" },
  { code: "fr", label: "FR" },
];

function HeaderLocaleToggle() {
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);

  return (
    <View className="mr-3 flex-row items-center rounded-full bg-surface border border-border p-0.5">
      {LOCALE_SEGMENTS.map((segment) => {
        const active = locale === segment.code;
        return (
          <AnimatedPressable
            key={segment.code}
            onPress={() => setLocale(segment.code)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className={`px-2.5 py-1 rounded-full ${
              active ? "bg-primary" : ""
            }`}
          >
            <Text
              className={`text-xs ${
                active
                  ? "font-extrabold text-on-primary"
                  : "font-bold text-muted"
              }`}
            >
              {segment.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const locale = useAppStore((s) => s.locale);
  const colors = useThemeColors();

  const homeLabel = translate(locale, "common", "tabs.home");
  const pantryLabel = translate(locale, "common", "tabs.pantry");
  const plannerLabel = translate(locale, "common", "tabs.planner");
  const shoppingLabel = translate(locale, "common", "tabs.shopping");
  const settingsLabel = translate(locale, "common", "tabs.settings");

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: "600",
        },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        headerStyle: {
          backgroundColor: colors.card,
        },
        headerShadowVisible: false,
        headerTintColor: colors.ink,
        headerTitleStyle: {
          fontSize: 17,
          fontWeight: "700",
        },
        headerRight: () => <HeaderLocaleToggle />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: homeLabel,
          tabBarLabel: homeLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="pantry"
        options={{
          title: pantryLabel,
          tabBarLabel: pantryLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="basket-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="planner"
        options={{
          title: plannerLabel,
          tabBarLabel: plannerLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="shopping"
        options={{
          title: shoppingLabel,
          tabBarLabel: shoppingLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cart-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: settingsLabel,
          tabBarLabel: settingsLabel,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
