import type { ThemeDefinition } from "./types";

/** Satu-satunya tema: palet widget RSI Gondanglegi (siang + varian malam). */
export const RSI_THEME: ThemeDefinition = {
  isDark: false,
  accent: "#13926A",
  accentSoft: "rgba(19, 146, 106, 0.15)",
  widgetBg: "rgba(255, 255, 255, 0.92)",
  glassBg: "linear-gradient(160deg, rgba(255, 255, 255, 0.88), rgba(236, 250, 244, 0.82))",
  widgetBorder: "rgba(19, 110, 88, 0.24)",
  textPrimary: "#15302A",
  textMuted: "#4B6A62",
  clockVariant: "digital",
  catZoneYPercent: 82,
  stickyPalette: ["#FFF3A1", "#D4F5E8", "#FFE0C7", "#DCEBFF"],
  nightVariant: {
    isDark: true,
    accent: "#3FD6A0",
    accentSoft: "rgba(63, 214, 160, 0.16)",
    widgetBg: "rgba(12, 20, 28, 0.90)",
    glassBg: "linear-gradient(160deg, rgba(14, 30, 34, 0.82), rgba(8, 16, 26, 0.76))",
    widgetBorder: "rgba(94, 230, 180, 0.24)",
    textPrimary: "#EAF6F2",
    textMuted: "#9DB9B1",
  },
};
