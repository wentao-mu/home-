import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}",
    "./src/server/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        cash: {
          50: "#f0fbf4",
          100: "#dcf7e6",
          500: "#17803d",
          600: "#137236",
          700: "#0b5f2a"
        },
        ink: "#1d1d1f"
      },
      boxShadow: {
        soft: "0 18px 45px rgba(15, 23, 42, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
