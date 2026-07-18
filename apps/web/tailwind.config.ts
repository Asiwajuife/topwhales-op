import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f9f4",
          100: "#dcf1e3",
          200: "#b9e3c8",
          300: "#8ccfa8",
          400: "#5cb380",
          500: "#3d8f63",
          600: "#2d6a4f",
          700: "#235640",
          800: "#1c4633",
          900: "#163829",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
