type ColorType =
  | "accent"
  | "primary"
  | "secondary"
  | "success"
  | "warning"
  | "danger"
  | "neutrals"
  | "text";

type ColorShades = {
  [color in ColorType]?: number[];
};

const baseShades = [300, 400, 500, 600];
const extendedShades = [200, ...baseShades];

const colorShades: ColorShades = {
  accent: baseShades,
  primary: extendedShades,
  secondary: [200, 250, ...baseShades],
  success: baseShades,
  warning: baseShades,
  danger: [...baseShades, 700],
  neutrals: [50, 100, ...extendedShades, 700],
  text: [50, 300, 400, 500],
};

const generateTailwindColorOptionShades = (shades: ColorShades): string[] =>
  Object.entries(shades).flatMap(([category, shadeNumbers]) =>
    shadeNumbers.map((shade) => `${category}-${shade}`),
  );

export const themeColorOptions = generateTailwindColorOptionShades(colorShades);
