import { ThemeMode } from "../config/app.config";

export interface ThemeColorTokens {
  canvas: string;
  card: string;
  surface: string;
  border: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  ink: string;
  muted: string;
  success: string;
  warning: string;
  danger: string;
}

export const THEME_COLORS: Record<ThemeMode, ThemeColorTokens> = {
  light: {
    canvas: "#FFFFFF",
    card: "#FFFFFF",
    surface: "#F4F5FA",
    border: "#E5E7EB",
    primary: "#25299C",
    primarySoft: "#EEF0FF",
    onPrimary: "#FFFFFF",
    accent: "#D97706",
    accentSoft: "#FEF3C7",
    onAccent: "#FFFFFF",
    ink: "#111827",
    muted: "#6B7280",
    success: "#15803D",
    warning: "#D97706",
    danger: "#DC2626",
  },
  dark: {
    canvas: "#161513",
    card: "#201E1B",
    surface: "#2A2723",
    border: "#34312C",
    primary: "#6366F1",
    primarySoft: "#1E2042",
    onPrimary: "#FFFFFF",
    accent: "#F59E0B",
    accentSoft: "#3B2A12",
    onAccent: "#161513",
    ink: "#F5F4F0",
    muted: "#A8A29E",
    success: "#22C55E",
    warning: "#F59E0B",
    danger: "#F87171",
  },
};
