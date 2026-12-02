import { ReactNode, useRef } from "react";
import {
  Animated,
  GestureResponderEvent,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
} from "react-native";

export interface AnimatedPressableProps
  extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  className?: string;
  containerClassName?: string;
  style?: StyleProp<ViewStyle>;
}

const OUTER_CLASS_PATTERN =
  /^(flex-1|flex-grow|flex-shrink|shrink-0|w-full|self-|m[trblxy]?-)/;

function splitClasses(className?: string): {
  outer: string;
  inner: string;
} {
  if (!className) return { outer: "", inner: "" };
  const outerTokens: string[] = [];
  const innerTokens: string[] = [];

  for (const token of className.trim().split(/\s+/)) {
    if (!token) continue;
    if (OUTER_CLASS_PATTERN.test(token)) {
      outerTokens.push(token);
    } else {
      innerTokens.push(token);
    }
  }

  return {
    outer: outerTokens.join(" "),
    inner: innerTokens.join(" "),
  };
}

export function AnimatedPressable({
  children,
  className,
  containerClassName,
  style,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  ...rest
}: AnimatedPressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const { outer, inner } = splitClasses(className);
  const resolvedOuterClassName = [outer, containerClassName]
    .filter(Boolean)
    .join(" ");

  const handlePressIn = (event: GestureResponderEvent) => {
    if (!disabled) {
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 0.97,
          useNativeDriver: true,
          speed: 50,
          bounciness: 4,
        }),
        Animated.timing(opacity, {
          toValue: 0.88,
          duration: 90,
          useNativeDriver: true,
        }),
      ]).start();
    }
    onPressIn?.(event);
  };

  const handlePressOut = (event: GestureResponderEvent) => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 40,
        bounciness: 6,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
    onPressOut?.(event);
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      className={resolvedOuterClassName || undefined}
      {...rest}
    >
      <Animated.View
        className={inner || undefined}
        style={[
          {
            transform: [{ scale }],
            opacity: disabled ? 0.55 : opacity,
          },
          style,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
