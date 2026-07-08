/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Barlow Condensed"', "sans-serif"],
        body: ["Barlow", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        void: "rgb(var(--color-void) / <alpha-value>)",
        deep: "rgb(var(--color-deep) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        raised: "rgb(var(--color-raised) / <alpha-value>)",
        border: "rgb(var(--color-border) / <alpha-value>)",
        "border-bright": "rgb(var(--color-border-bright) / <alpha-value>)",
        amber: {
          DEFAULT: "rgb(var(--color-amber) / <alpha-value>)",
          dim: "rgb(var(--color-amber-dim) / <alpha-value>)",
          glow: "rgb(var(--color-amber) / 0.12)",
        },
        ember: "rgb(var(--color-ember) / <alpha-value>)",
        cyan: {
          DEFAULT: "rgb(var(--color-cyan) / <alpha-value>)",
          dim: "rgb(var(--color-cyan-dim) / <alpha-value>)",
          glow: "rgb(var(--color-cyan) / 0.14)",
        },
        success: "rgb(var(--color-success) / <alpha-value>)",
        violet: "rgb(var(--color-violet) / <alpha-value>)",
        text: {
          DEFAULT: "rgb(var(--color-text) / <alpha-value>)",
          muted: "rgb(var(--color-text-muted) / <alpha-value>)",
          dim: "rgb(var(--color-text-dim) / <alpha-value>)",
        },
      },
      backgroundImage: {
        "grid-dots":
          "radial-gradient(circle, rgb(var(--color-border)) 1px, transparent 1px)",
        "grid-lines":
          "linear-gradient(rgb(var(--color-border) / 0.16) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--color-border) / 0.16) 1px, transparent 1px)",
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "amber-glow":
          "radial-gradient(ellipse at center, rgb(var(--color-amber) / 0.15) 0%, transparent 70%)",
        "cyan-glow":
          "radial-gradient(ellipse at center, rgb(var(--color-cyan) / 0.15) 0%, transparent 70%)",
      },
      backgroundSize: {
        "grid-sm": "24px 24px",
        "grid-md": "40px 40px",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spin-slow": "spin 4s linear infinite",
        "fade-up": "fadeUp 0.6s ease forwards",
        shimmer: "shimmer 2s linear infinite",
        "radar-sweep": "radarSweep 4s linear infinite",
        "blink-cursor": "blinkCursor 1s step-end infinite",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        radarSweep: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        blinkCursor: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
      },
      boxShadow: {
        amber: "0 10px 24px rgb(var(--color-amber) / 0.28)",
        "amber-lg": "0 14px 34px rgb(var(--color-amber) / 0.3)",
        cyan: "0 10px 24px rgb(var(--color-cyan) / 0.24)",
        "cyan-lg": "0 14px 34px rgb(var(--color-cyan) / 0.28)",
        ember: "0 10px 24px rgb(var(--color-ember) / 0.24)",
        surface: "var(--shadow-surface)",
      },
    },
  },
  plugins: [],
};
