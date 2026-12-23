import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/frontend/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/shared/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Most of the app is set in `text-xs`; 12px was hard to read
      fontSize: {
        xs: ["13px", "18px"],
      },
      colors: {
        // Pycube Design System — Clinical Blue (Primary)
        brand: {
          50: "#eaf3fb",
          100: "#cfe3f6",
          200: "#a5cbec",
          300: "#6face0",
          400: "#3d8ad1",
          500: "#1a6fbe",
          600: "#1a6fbe",
          700: "#0e5aa0",
          800: "#0b4880",
          900: "#0a3a66",
          950: "#0a2a49",
        },
        // Pycube Design System — Teal / Cyan (Accent)
        accent: {
          50: "#e5f8fa",
          100: "#c2eff3",
          200: "#8fe2ea",
          300: "#54cedc",
          400: "#20b6c9",
          500: "#0e9cb0",
          600: "#0b7e8f",
          700: "#0a6373",
        },
        // Pycube Design System — Clinical Navy
        navy: {
          700: "#143456",
          800: "#0e2a47",
          900: "#0a2540",
        },
        surface: {
          DEFAULT: "var(--surface)",
          elevated: "var(--surface-elevated)",
          muted: "var(--surface-muted)",
          subtle: "var(--surface-subtle)",
          sidebar: "var(--surface-sidebar)",
        },
        border: {
          DEFAULT: "var(--border)",
          strong: "var(--border-strong)",
        },
        ink: {
          DEFAULT: "var(--ink)",
          secondary: "var(--ink-secondary)",
          muted: "var(--ink-muted)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px 0 rgb(10 37 64 / 0.05), 0 4px 16px -4px rgb(10 37 64 / 0.07)",
        "card-hover": "0 2px 4px 0 rgb(10 37 64 / 0.05), 0 12px 28px -6px rgb(10 37 64 / 0.14)",
        popover: "0 12px 28px rgb(10 37 64 / 0.12), 0 4px 10px rgb(10 37 64 / 0.06)",
        drawer: "-8px 0 28px rgb(10 37 64 / 0.14)",
        "brand-lift": "0 8px 20px rgb(26 111 190 / 0.28)",
      },
      borderRadius: {
        card: "12px",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "slide-in-right": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.15s ease-out",
        "slide-in-right": "slide-in-right 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
        "scale-in": "scale-in 0.15s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
