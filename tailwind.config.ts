import type { Config } from "tailwindcss";

// Alte Lila-/Violett-Akzente (fuchsia, violet, purple, indigo) folgen dem gewählten Farbthema statt fest
// eingetragener Farben: alles leitet sich aus --primary ab, gemischt mit Hintergrund bzw. Schrift.
// Helle Stufen (200–400) werden so in Hell- und Dunkelmodus gut lesbarer Text, dunkle Stufen (800–950)
// dezente getönte Flächen, 500–700 kräftige Flächen für weiße Schrift.
const mix = (pct: number, other: string) => `color-mix(in srgb, hsl(var(--primary) / <alpha-value>) ${pct}%, ${other})`;
const BG = "hsl(var(--background) / <alpha-value>)", FG = "hsl(var(--foreground) / <alpha-value>)", DARK = "rgb(0 0 0 / <alpha-value>)";
const themed = {
  50: mix(10, BG), 100: mix(18, BG), 200: mix(45, FG), 300: mix(62, FG), 400: mix(80, FG),
  500: "hsl(var(--primary) / <alpha-value>)", 600: mix(84, DARK), 700: mix(68, DARK),
  800: mix(32, BG), 900: mix(22, BG), 950: mix(14, BG),
};

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: { center: true, padding: "2rem", screens: { "2xl": "1400px" } },
    extend: {
      gridTemplateColumns: { "16": "repeat(16, minmax(0, 1fr))" },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        violet: themed, purple: themed, fuchsia: themed, indigo: themed,
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          glow: "hsl(var(--primary-glow))",
        },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          glow: "hsl(var(--accent-glow))",
        },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      backgroundImage: {
        'gradient-primary': 'var(--gradient-primary)',
        'gradient-cosmic': 'var(--gradient-cosmic)',
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
