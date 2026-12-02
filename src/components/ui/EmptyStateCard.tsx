import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { useThemeColors } from "../../theme/useThemeColors";
import { AppButton } from "./AppButton";
import { AppCard } from "./AppCard";

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
}

export interface EmptyStateCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

export function EmptyStateCard({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  className,
}: EmptyStateCardProps) {
  const colors = useThemeColors();

  return (
    <AppCard className={`p-6 items-center gap-3.5 ${className ?? ""}`}>
      <View className="w-14 h-14 rounded-full bg-primary-soft items-center justify-center">
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>

      <View className="items-center gap-1.5">
        <Text className="text-base font-extrabold text-ink text-center">
          {title}
        </Text>
        {description ? (
          <Text className="text-xs text-muted text-center leading-5">
            {description}
          </Text>
        ) : null}
      </View>

      {(primaryAction || secondaryAction) && (
        <View className="flex-row flex-wrap items-center justify-center gap-2.5 w-full pt-1">
          {primaryAction && (
            <AppButton
              label={primaryAction.label}
              onPress={primaryAction.onPress}
              icon={primaryAction.icon}
              loading={primaryAction.loading}
              variant="primary"
              size="md"
              className="flex-1"
            />
          )}
          {secondaryAction && (
            <AppButton
              label={secondaryAction.label}
              onPress={secondaryAction.onPress}
              icon={secondaryAction.icon}
              loading={secondaryAction.loading}
              variant="accent"
              size="md"
              className="flex-1"
            />
          )}
        </View>
      )}
    </AppCard>
  );
}
