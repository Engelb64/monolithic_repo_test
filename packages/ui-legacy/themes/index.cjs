// commonJS import needed until we are able to upgrade storybook to v7
// which requires > node v16
const Colors = require("./colors.cjs");

module.exports = () => ({
  // Colors
  "@primary-color": "#001c3d",
  "@success-color": "#008C73",
  "@error-color": "#AF2712",
  "@warning-color": "#fdb913",
  "@link-color": Colors.link,

  // Font
  "@font-family":
    'var(--cen-font-family), "Whitney A", "Whitney B", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Oxygen", "Ubuntu", "Cantarell", "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif;',
  "@font-size-lg": "16px",
  "@font-size-base": "16px",

  // Layout
  "@layout-body-background": Colors.bg_gray,
  "@layout-header-background": "#001c3d",

  // Components
  "@text-color": Colors.text,
  "@heading-color": Colors.text,
  "@border-radius-base": "1px",
  "@border-color-base": Colors.cool_gray,

  // Button
  "@btn-font-size-lg": "16px",

  // Shadow
  "@shadow-color": "rgba(0, 0, 0, .1)",
  "@box-shadow-base": "@shadow-1-down",
  "@shadow-1-up": "0 2px 10px @box-shadow-base",
  "@shadow-1-down": "0 2px 10px @shadow-color",
  "@shadow-1-left": "-2px 0 10px @shadow-color",
  "@shadow-1-right": "2px 0 10px @shadow-color",

  // Card
  "@card-padding-wider": "24px",

  // Items
  "@item-hover-bg": Colors.fog_gray,
  "@item-active-bg": Colors.fog_gray,

  // Table
  "@table-padding-vertical": "12px",

  // Input
  "@input-placeholder-color": Colors.placeholder_gray,
  "@input-height-lg": "36px",

  "@disabled-bg": "#EDEFF4",
  "@modal-mask-bg": `fade(${Colors.placeholder_gray}, 30%)`,
});
