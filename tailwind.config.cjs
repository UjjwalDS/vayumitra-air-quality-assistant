/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./public/**/*.html", "./public/js/**/*.js"],
  theme: {
    extend: {
      colors: {
        primary: "#0F766E",
        "primary-dark": "#0B554F",
        "primary-light": "#14B8A6",
        "primary-container": "#0F766E",
        "on-primary-container": "#E6FFFA",
        secondary: "#0D9488",
        "secondary-container": "#CCFBF1",
        "on-secondary-container": "#115E59",
        surface: "#F8FAFC",
        "surface-dim": "#E2E8F0",
        "surface-container-lowest": "#FFFFFF",
        "surface-container-low": "#F1F5F9",
        "surface-container": "#E2E8F0",
        "surface-container-high": "#CBD5E1",
        "on-surface": "#0F172A",
        "on-surface-variant": "#475569",
        outline: "#94A3B8",
        "outline-variant": "#E2E8F0",
        error: "#DC2626",
        "error-container": "#FEE2E2",
        "on-error-container": "#991B1B",
        warning: "#D97706",
        "warning-container": "#FEF3C7",
        "on-warning-container": "#92400E"
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ["Plus Jakarta Sans", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"]
      }
    }
  },
  plugins: [require("@tailwindcss/forms")]
};
