/* GENERATED FROM tokens.json -- DO NOT EDIT. Run scripts/build-tokens.mjs. */
// Portable design tokens (colors as hex). Web consumes the theme via
// src/index.css; mobile (Expo) and any other platform import this object so the
// whole product shares one source of truth.
export const tokens = {
  "color": {
    "light": {
      "background": "#fcfaf8",
      "foreground": "#132639",
      "card": "#ffffff",
      "cardForeground": "#132639",
      "popover": "#ffffff",
      "popoverForeground": "#132639",
      "primary": "#248f8f",
      "primaryForeground": "#ffffff",
      "secondary": "#dbf0e2",
      "secondaryForeground": "#1a6666",
      "muted": "#efece7",
      "mutedForeground": "#52667a",
      "accent": "#f5c73d",
      "accentForeground": "#132639",
      "destructive": "#d92626",
      "destructiveForeground": "#ffffff",
      "border": "#e0dbd1",
      "input": "#e0dbd1",
      "ring": "#248f8f",
      "chart1": "#248f8f",
      "chart2": "#f4c025",
      "chart3": "#3fa662",
      "chart4": "#e86e30",
      "chart5": "#5379c6",
      "sidebar": "#f8f6f1",
      "sidebarForeground": "#132639",
      "sidebarBorder": "#e0dbd1",
      "sidebarPrimary": "#248f8f",
      "sidebarPrimaryForeground": "#ffffff",
      "sidebarAccent": "#dbf0e2",
      "sidebarAccentForeground": "#1a6666",
      "sidebarRing": "#248f8f"
    },
    "dark": {
      "background": "#0d1a26",
      "foreground": "#fcfaf8",
      "card": "#0f1f2e",
      "cardForeground": "#fcfaf8",
      "popover": "#0f1f2e",
      "popoverForeground": "#fcfaf8",
      "primary": "#2eb8b8",
      "primaryForeground": "#0d1a26",
      "secondary": "#1f472c",
      "secondaryForeground": "#dbf0e2",
      "muted": "#132639",
      "mutedForeground": "#c2b8a3",
      "accent": "#f2b90d",
      "accentForeground": "#0d1a26",
      "destructive": "#ad1f1f",
      "destructiveForeground": "#fcfaf8",
      "border": "#1a334d",
      "input": "#1a334d",
      "ring": "#2eb8b8",
      "chart1": "#2eb8b8",
      "chart2": "#f4c025",
      "chart3": "#46b96c",
      "chart4": "#eb7e47",
      "chart5": "#7997d2",
      "sidebar": "#0f1f2e",
      "sidebarForeground": "#fcfaf8",
      "sidebarBorder": "#1a334d",
      "sidebarPrimary": "#2eb8b8",
      "sidebarPrimaryForeground": "#0d1a26",
      "sidebarAccent": "#1f472c",
      "sidebarAccentForeground": "#dbf0e2",
      "sidebarRing": "#2eb8b8"
    }
  },
  "fontFamily": {
    "sans": [
      "Inter",
      "sans-serif"
    ],
    "serif": [
      "Georgia",
      "serif"
    ],
    "mono": [
      "Menlo",
      "monospace"
    ]
  },
  "radius": "0.5rem",
  "spacing": "0.25rem"
} as const;

export type Tokens = typeof tokens;
export default tokens;
