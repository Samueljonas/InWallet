import { Platform, StatusBar } from "react-native";

/**
 * Design System — Neutral Industrial
 * - Dark: Carbon & Brushed Steel
 * - Light: Architectural Stone & Graphite
 *
 * Paleta neutra, limpa e suave com contraste WCAG AA:
 * - #111315 (Carbon Charcoal)
 * - #181B1F (Brushed Dark Steel)
 * - #566E83 / #3F5264 (Industrial Steel)
 * - #9CA3AB (Neutral Concrete Grey)
 * - #F4F5F6 (Architectural Stone)
 */

export type ThemeName = "dark" | "light";

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceSubtle: string;
  surfaceHover: string;
  border: string;
  borderStrong: string;
  borderFocus: string;
  text: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  primarySoft: string;
  primaryBorder: string;
  income: string;
  incomeBg: string;
  incomeBorder: string;
  expense: string;
  expenseBg: string;
  expenseBorder: string;
  warning: string;
  warningBg: string;
  white: string;
  slate800: string;
  slate900: string;
  onPrimary: string;
  backdrop: string;
}

/** Tema escuro (padrão) — Carbon & Brushed Steel */
export const darkColors: Palette = {
  bg: "#111315",
  surface: "#181B1F",
  surfaceAlt: "#1F2328",
  surfaceSubtle: "#14171A",
  surfaceHover: "#262B31",

  border: "rgba(226, 230, 235, 0.08)",
  borderStrong: "rgba(226, 230, 235, 0.15)",
  borderFocus: "#7D93A8",

  text: "#ECEEF0",
  textMuted: "#9CA3AB",
  textFaint: "#6F7780",

  primary: "#566E83",
  primaryLight: "#8FA5BA",
  primaryDark: "#435769",
  primarySoft: "rgba(143, 165, 186, 0.12)",
  primaryBorder: "rgba(143, 165, 186, 0.24)",

  income: "#5CA889",
  incomeBg: "rgba(92, 168, 137, 0.11)",
  incomeBorder: "rgba(92, 168, 137, 0.24)",
  expense: "#D47474",
  expenseBg: "rgba(212, 116, 116, 0.11)",
  expenseBorder: "rgba(212, 116, 116, 0.24)",
  warning: "#CCA05C",
  warningBg: "rgba(204, 160, 92, 0.12)",

  white: "#FFFFFF",
  slate800: "#1E2227",
  slate900: "#111315",
  onPrimary: "#FFFFFF",
  backdrop: "rgba(10, 12, 14, 0.72)",
};

/** Tema claro — Architectural Stone & Graphite (contraste WCAG AA) */
export const lightColors: Palette = {
  bg: "#F4F5F6",
  surface: "#FFFFFF",
  surfaceAlt: "#ECEEF0",
  surfaceSubtle: "#F8F9FA",
  surfaceHover: "#E2E5E9",

  border: "rgba(23, 25, 28, 0.08)",
  borderStrong: "rgba(23, 25, 28, 0.15)",
  borderFocus: "#465B6E",

  text: "#17191C",
  textMuted: "#59616A",
  textFaint: "#7B838C",

  primary: "#3F5264",
  primaryLight: "#566E83",
  primaryDark: "#2E3E4D",
  primarySoft: "rgba(63, 82, 100, 0.09)",
  primaryBorder: "rgba(63, 82, 100, 0.22)",

  income: "#2E7D62",
  incomeBg: "rgba(46, 125, 98, 0.09)",
  incomeBorder: "rgba(46, 125, 98, 0.22)",
  expense: "#B54B4B",
  expenseBg: "rgba(181, 75, 75, 0.08)",
  expenseBorder: "rgba(181, 75, 75, 0.20)",
  warning: "#A87B32",
  warningBg: "rgba(168, 123, 50, 0.10)",

  white: "#FFFFFF",
  slate800: "#262B31",
  slate900: "#17191C",
  onPrimary: "#FFFFFF",
  backdrop: "rgba(17, 19, 21, 0.45)",
};

export const palettes: Record<ThemeName, Palette> = {
  dark: darkColors,
  light: lightColors,
};

/**
 * Objeto reativo de cores sincronizado com o tema ativo.
 * Permite tanto acesso direto (`colors.primary`) quanto via hook `useTheme()`.
 */
export const colors: Palette = { ...darkColors };

export function applyThemePalette(name: ThemeName): void {
  Object.assign(colors, palettes[name]);
}

export const chartPalettes: Record<ThemeName, string[]> = {
  dark: [
    "#7E96AC",
    "#5CA889",
    "#B89B72",
    "#9A8EB5",
    "#6E859B",
    "#8D96A0",
    "#C48A78",
  ],
  light: [
    "#3F5264",
    "#2E7D62",
    "#9E7B47",
    "#6E6588",
    "#566E83",
    "#737C86",
    "#A36455",
  ],
};

export const chartPalette = chartPalettes.dark;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 10, lg: 14, xl: 18, pill: 999 };
export const maxContentWidth = 740;

export const topInset = Platform.select({
  ios: 56,
  android: (StatusBar.currentHeight ?? 24) + 12,
  default: 24,
}) as number;

export function buildShadows(name: ThemeName) {
  const isDark = name === "dark";
  const card = Platform.select({
    web: {
      boxShadow: isDark
        ? "0 2px 10px rgba(0, 0, 0, 0.22)"
        : "0 1px 2px rgba(23, 25, 28, 0.04), 0 3px 10px rgba(23, 25, 28, 0.04)",
    } as any,
    default: {
      shadowColor: isDark ? "#000000" : "#17191C",
      shadowOffset: { width: 0, height: isDark ? 2 : 1 },
      shadowOpacity: isDark ? 0.18 : 0.04,
      shadowRadius: isDark ? 6 : 4,
      elevation: isDark ? 2 : 1,
    },
  }) as object;
  const hero = Platform.select({
    web: {
      boxShadow: isDark
        ? "0 6px 22px rgba(0, 0, 0, 0.32)"
        : "0 4px 18px rgba(23, 25, 28, 0.07)",
    } as any,
    default: {
      shadowColor: isDark ? "#000000" : "#17191C",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.24 : 0.07,
      shadowRadius: 12,
      elevation: 4,
    },
  }) as object;
  return { shadowCard: card, shadowHero: hero };
}

export const { shadowCard, shadowHero } = buildShadows("dark");
