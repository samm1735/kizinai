import { ReactNode } from "react";
import {
  GestureResponderEvent,
  StyleProp,
  View,
  ViewStyle,
} from "react-native";
import { AnimatedPressable } from "../AnimatedPressable";

export interface AppCardProps {
  children: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  padded?: boolean;
  className?: string;
  containerClassName?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppCard({
  children,
  onPress,
  disabled,
  padded = true,
  className,
  containerClassName,
  style,
}: AppCardProps) {
  const baseClasses = [
    "bg-card border border-border rounded-2xl",
    padded ? "p-4" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (onPress) {
    return (
      <AnimatedPressable
        onPress={onPress}
        disabled={disabled}
        className={baseClasses}
        containerClassName={containerClassName}
        style={style}
      >
        {children}
      </AnimatedPressable>
    );
  }

  return (
    <View className={baseClasses} style={style}>
      {children}
    </View>
  );
}
