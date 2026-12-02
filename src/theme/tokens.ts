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
    surface: "#F4F6F5",
    border: "#E5E7EB",
    primary: "#15803D",
    primarySoft: "#ECFDF3",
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
    primary: "#22C55E",
    primarySoft: "#143322",
    onPrimary: "#0B150E",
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
