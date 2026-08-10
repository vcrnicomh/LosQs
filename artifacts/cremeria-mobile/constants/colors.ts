/**
 * Design tokens for Cremería POS Mobile.
 * Derived from the web app's index.css CSS variables (teal/dairy palette).
 */

const colors = {
  light: {
    // ── Surfaces ──────────────────────────────────────
    background: '#FAF8F5',       // hsl(40 33% 98%)
    foreground: '#132639',       // hsl(210 50% 15%)
    card: '#FFFFFF',
    cardForeground: '#132639',

    // ── Primary — teal ────────────────────────────────
    primary: '#238F8F',          // hsl(180 60% 35%)
    primaryForeground: '#FFFFFF',

    // ── Secondary — soft green ─────────────────────────
    secondary: '#DCF0E3',        // hsl(140 40% 90%)
    secondaryForeground: '#1A6B6B',

    // ── Muted ─────────────────────────────────────────
    muted: '#EBEAE6',            // hsl(40 20% 92%)
    mutedForeground: '#526680',  // hsl(210 20% 40%)

    // ── Accent — amber ────────────────────────────────
    accent: '#F5C63D',           // hsl(45 90% 60%)
    accentForeground: '#132639',

    // ── Destructive ───────────────────────────────────
    destructive: '#D92626',      // hsl(0 70% 50%)
    destructiveForeground: '#FFFFFF',

    // ── Borders & inputs ──────────────────────────────
    border: '#E0DBCF',           // hsl(40 20% 85%)
    input: '#E0DBCF',
  },

  dark: {
    background: '#0D1A26',       // hsl(210 50% 10%)
    foreground: '#FAF8F5',
    card: '#0F2030',             // hsl(210 50% 12%)
    cardForeground: '#FAF8F5',

    primary: '#2DBDBD',          // hsl(180 60% 45%)
    primaryForeground: '#0D1A26',

    secondary: '#1F3D28',        // hsl(140 40% 20%)
    secondaryForeground: '#DCF0E3',

    muted: '#132639',            // hsl(210 50% 15%)
    mutedForeground: '#C2B8A3',  // hsl(40 20% 70%)

    accent: '#F5C63D',
    accentForeground: '#0D1A26',

    destructive: '#B32020',
    destructiveForeground: '#FAF8F5',

    border: '#1A3347',           // hsl(210 50% 20%)
    input: '#1A3347',
  },

  // Border radius in px — matches web app's --radius: 0.5rem (8px)
  radius: 8,
};

export default colors;
