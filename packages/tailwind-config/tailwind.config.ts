import type { Config } from "tailwindcss";

// content should always only be defined by the consumer of the config
const config: Omit<Config, "content"> & { content?: never } = {
  corePlugins: {
    preflight: false,
  },
  darkMode: ["class"],
  prefix: "",
  safelist: [
    {
      pattern:
        /(text|bg|border|ring)-(accent|primary|secondary|success|danger|warning|neutrals|text)-[0-9]{3}/,
    },
  ],
  theme: {
    fontFamily: {
      center: [
        "var(--cen-font-family)",
        "'Whitney A'",
        "'Whitney B'",
        "system-ui",
        "-apple-system",
        "BlinkMacSystemFont",
        "'Segoe UI'",
        "Roboto",
        "Oxygen",
        "Ubuntu",
        "Cantarell",
        "'Fira Sans'",
        "'Droid Sans'",
        "'Helvetica Neue'",
        "sans-serif",
      ],
    },
    fontSize: {
      xs: ["0.625rem", "1.25rem"],
      sm: ["0.75rem", "1rem"],
      md: ["0.875rem", "1.25rem"],
      base: ["1rem", "1.50rem"],
      lg: ["1.125rem", "1.5rem"],
      xl: ["1.25rem", "1.5rem"],
      "2xl": ["1.75rem", "2.25rem"],
    },
    fontWeight: {
      normal: "500",
      semibold: "600",
      bold: "700",
    },
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      boxShadow: {
        card: "0px 2px 10px 0px rgba(0, 0, 0, 0.10)",
      },
      colors: {
        accent: {
          300: "#FFF8E7",
          400: "#FEE29F",
          500: "#FDB913",
          600: "#E1A209",
        },
        success: {
          300: "#EDF7F4",
          400: "#83C8B2",
          500: "#39816A",
          600: "#265546",
        },
        warning: {
          300: "#FFF8E7",
          400: "#FEE29F",
          500: "#FDB913",
          600: "#E1A209",
        },
        danger: {
          300: "#FBECE9",
          350: "#EEDFDC",
          400: "#E7907E",
          500: "#D84628",
          600: "#B73115",
          700: "#931800",
        },
        primary: {
          200: "#F1F5FD",
          300: "#CBE3F5",
          400: "#4C7DF0",
          450: "#0168BE",
          500: "#0E4C81",
          550: "#09355A",
          600: "#001C3D",
        },
        secondary: {
          200: "#E1EFED",
          250: "#AAE5D1",
          300: "#91C4B7",
          400: "#33A38D",
          500: "#226D5E",
          600: "#184E43",
        },
        neutrals: {
          50: "#FFFFFF",
          100: "#F8F8F8",
          200: "#F0F0F0",
          250: "#D8D8D8",
          300: "#E4E7ED",
          400: "#000000",
          450: "#9DA7B3",
          500: "#999999",
          600: "#606060",
          700: "#212121",
        },
        text: {
          50: "#FFFFFF",
          300: "#000000",
          400: "#000000",
          500: "#212121",
        },
      },
    },
  },
};

export default config;
