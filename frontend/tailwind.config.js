/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#07080C",
          900: "#0B0D13",
          800: "#12151E",
          700: "#1A1E2B",
        },
        vayu: {
          cyan: "#2DD4BF",
          sky: "#38BDF8",
          amber: "#F59E0B",
          crimson: "#EF4444",
        },
        aqi: {
          good: "#10B981",
          satisfactory: "#84CC16",
          moderate: "#EAB308",
          poor: "#F97316",
          verypoor: "#EF4444",
          severe: "#DC2626",
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
