import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useThemeColors } from "../../theme/useThemeColors";
import { AnimatedPressable } from "../AnimatedPressable";

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxHeightClassName?: string;
}

export function BottomSheetModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  maxHeightClassName = "max-h-[85%]",
}: BottomSheetModalProps) {
  const colors = useThemeColors();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1 justify-end"
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close modal"
          style={StyleSheet.absoluteFill}
          className="bg-black/50"
        />

        <View
          className={`bg-card border-t border-border rounded-t-3xl px-4 pt-2.5 pb-6 gap-3 ${maxHeightClassName}`}
        >
          {/* Drag Handle Bar */}
          <View className="w-10 h-1 rounded-full bg-border self-center mb-1" />

          {/* Header */}
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1">
              <Text className="text-lg font-extrabold text-ink">{title}</Text>
              {subtitle ? (
                <Text className="text-xs text-muted mt-0.5">{subtitle}</Text>
              ) : null}
            </View>

            <AnimatedPressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="w-8 h-8 rounded-full bg-surface border border-border items-center justify-center"
            >
              <Ionicons name="close" size={18} color={colors.muted} />
            </AnimatedPressable>
          </View>

          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
