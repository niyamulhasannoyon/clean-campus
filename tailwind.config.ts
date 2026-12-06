import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-jakarta)",
          "var(--font-bengali)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: ["var(--font-ibm-plex-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        ledger: {
          canvas: "rgb(var(--bg-canvas-rgb) / <alpha-value>)",
          surface: "rgb(var(--bg-surface-rgb) / <alpha-value>)",
          recessed: "rgb(var(--bg-recessed-rgb) / <alpha-value>)",
          border: "rgb(var(--border-hairline-rgb) / <alpha-value>)",
          ink: "rgb(var(--text-primary-rgb) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary-rgb) / <alpha-value>)",
          muted: "rgb(var(--text-muted-rgb) / <alpha-value>)",
          forest: "rgb(var(--accent-primary-rgb) / <alpha-value>)",
          forestHover: "rgb(var(--accent-primary-hover-rgb) / <alpha-value>)",
          forestInk: "rgb(var(--accent-primary-fg-rgb) / <alpha-value>)",
          emerald: "rgb(var(--accent-emerald-rgb) / <alpha-value>)",
          accentInk: "rgb(var(--accent-ink-rgb) / <alpha-value>)",
          ochre: "rgb(var(--accent-ochre-rgb) / <alpha-value>)",
          amber: "rgb(var(--accent-ochre-rgb) / <alpha-value>)",
          crimson: "rgb(var(--accent-danger-rgb) / <alpha-value>)",
          teal: "rgb(var(--teal-card-rgb) / <alpha-value>)",
          tealLink: "rgb(var(--teal-link-rgb) / <alpha-value>)",
          roleBorder: "rgb(var(--role-card-border-rgb) / <alpha-value>)",
          glow: "var(--accent-glow)",
          glass: "var(--glass-bg)",
          glassBorder: "var(--glass-border)",
          ringFocus: "var(--ring-focus)",
        },
      },
      backgroundImage: {
        "hero-gradient": "var(--gradient-hero)",
      },
      boxShadow: {
        ledger: "var(--surface-shadow)",
        soft: "var(--shadow-soft)",
        elevated: "var(--shadow-elevated)",
        glow: "var(--shadow-glow)",
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
    },
  },
  plugins: [],
};

export default config;
