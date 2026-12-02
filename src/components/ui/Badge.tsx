import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { useThemeColors } from "../../theme/useThemeColors";

export type BadgeVariant =
  | "primary"
  | "accent"
  | "neutral"
  | "success"
  | "warning";

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  size?: "sm" | "md";
  className?: string;
}

const VARIANT_STYLES: Record<BadgeVariant, { container: string; text: string }> =
  {
    primary: {
      container: "bg-primary-soft border border-primary/20",
      text: "text-primary",
    },
    accent: {
      container: "bg-accent-soft border border-accent/25",
      text: "text-accent",
    },
    neutral: {
      container: "bg-surface border border-border",
      text: "text-muted",
    },
    success: {
      container: "bg-primary-soft border border-success/20",
      text: "text-success",
    },
    warning: {
      container: "bg-accent-soft border border-warning/25",
      text: "text-warning",
    },
  };

export function Badge({
  label,
  variant = "neutral",
  icon,
  size = "sm",
  className,
}: BadgeProps) {
  const colors = useThemeColors();
  const styles = VARIANT_STYLES[variant];

  const iconColor =
    variant === "primary"
      ? colors.primary
      : variant === "success"
        ? colors.success
        : variant === "accent"
          ? colors.accent
          : variant === "warning"
            ? colors.warning
            : colors.muted;

  const sizeClasses =
    size === "md" ? "px-3 py-1.5 gap-1.5" : "px-2.5 py-1 gap-1";

  return (
    <View
      className={`self-start flex-row items-center rounded-full ${sizeClasses} ${styles.container} ${className ?? ""}`}
    >
      {icon && (
        <Ionicons
          name={icon}
          size={size === "md" ? 14 : 12}
          color={iconColor}
        />
      )}
      <Text
        numberOfLines={1}
        className={`text-xs font-bold ${styles.text}`}
      >
        {label}
      </Text>
    </View>
  );
}
