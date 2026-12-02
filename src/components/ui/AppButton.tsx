import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, GestureResponderEvent, Text } from "react-native";
import { useThemeColors } from "../../theme/useThemeColors";
import { AnimatedPressable } from "../AnimatedPressable";

export type AppButtonVariant = "primary" | "secondary" | "ghost" | "accent";
export type AppButtonSize = "sm" | "md" | "lg";

export interface AppButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  containerClassName?: string;
}

const SIZE_CLASSES: Record<
  AppButtonSize,
  { container: string; text: string; iconSize: number }
> = {
  sm: {
    container: "py-2 px-3 rounded-xl gap-1.5",
    text: "text-xs font-bold",
    iconSize: 15,
  },
  md: {
    container: "py-3 px-4 rounded-xl gap-2",
    text: "text-sm font-bold",
    iconSize: 17,
  },
  lg: {
    container: "py-4 px-5 rounded-2xl gap-2",
    text: "text-base font-bold",
    iconSize: 19,
  },
};

const VARIANT_CLASSES: Record<
  AppButtonVariant,
  { container: string; text: string }
> = {
  primary: {
    container: "bg-primary border border-primary",
    text: "text-on-primary",
  },
  secondary: {
    container: "bg-surface border border-border",
    text: "text-ink",
  },
  ghost: {
    container: "bg-transparent",
    text: "text-primary",
  },
  accent: {
    container: "bg-accent-soft border border-accent/30",
    text: "text-accent",
  },
};

export function AppButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "left",
  fullWidth = false,
  loading = false,
  disabled = false,
  className,
  containerClassName,
}: AppButtonProps) {
  const colors = useThemeColors();
  const sizeSpec = SIZE_CLASSES[size];
  const variantSpec = VARIANT_CLASSES[variant];

  const iconColor =
    variant === "primary"
      ? colors.onPrimary
      : variant === "accent"
        ? colors.accent
        : variant === "ghost"
          ? colors.primary
          : colors.ink;

  const isDisabled = disabled || loading;

  const buttonClasses = [
    "flex-row items-center justify-center",
    fullWidth ? "w-full" : "",
    sizeSpec.container,
    variantSpec.container,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={buttonClasses}
      containerClassName={containerClassName}
    >
      {loading ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        <>
          {icon && iconPosition === "left" && (
            <Ionicons name={icon} size={sizeSpec.iconSize} color={iconColor} />
          )}
          <Text
            numberOfLines={1}
            className={`${sizeSpec.text} ${variantSpec.text}`}
          >
            {label}
          </Text>
          {icon && iconPosition === "right" && (
            <Ionicons name={icon} size={sizeSpec.iconSize} color={iconColor} />
          )}
        </>
      )}
    </AnimatedPressable>
  );
}
