import { useAppStore } from "../store/useAppStore";
import { THEME_COLORS, ThemeColorTokens } from "./tokens";

export function useThemeColors(): ThemeColorTokens {
  const theme = useAppStore((s) => s.theme);
  return THEME_COLORS[theme];
}
