import type { Config } from "tailwindcss";

const config: Config = {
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
          canvas: "var(--bg-canvas)",
          surface: "var(--bg-surface)",
          recessed: "var(--bg-recessed)",
          border: "var(--border-hairline)",
          ink: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          forest: "var(--accent-primary)",
          forestHover: "var(--accent-primary-hover)",
          forestInk: "var(--accent-primary-fg)",
          emerald: "var(--accent-emerald)",
          accentInk: "var(--accent-ink)",
          ochre: "var(--accent-ochre)",
          crimson: "var(--accent-danger)",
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
