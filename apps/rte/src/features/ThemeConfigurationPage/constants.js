import { isValidURL } from "../../common/isValidUrl";

export const SITE_TITLE_RULES = [
  {
    required: true,
    message: "Please fill the site title",
  },
  {
    validator: (_, value, callback) =>
      callback(value.length > 100 ? "Exceeds character limit of 100" : undefined),
  },
];

export const LOGO_LINK_RULES = [
  {
    validator: (_, value, callback) =>
      callback(isValidURL(value) ? undefined : "Please enter a valid URL"),
  },
];

export const PRIMARY_COLOR_DETAILS =
  "The primary color in an app serves as a key visual element that represents your brand identity";
export const SECONDARY_COLOR_DETAILS =
  "The secondary color serves as a visual highlight or emphasis, guiding user attention to important elements such as tabs, selected items, and certain icons.";
export const MAIN_TEXT_COLOR =
  "This color is used for the headings and primary body text throughout the product.";
export const LINK_COLOR_DETAILS =
  "The link color serves to highlight specific clickable elements within the app";
export const BACKGROUND_COLOR_DETAILS = "Set the background color of the navigation bar";
export const ACTIVE_COLOR_DETAILS =
  "The active color is used on the underline for active state navigation links";
export const TEXT_ELEMENT_COLOR_DETAILS =
  "Set the color for text and elements within the navigation bar";

export const MB = 1024 * 1024;

export const FORM_FIELDS = [
  "primaryColor",
  "secondaryColor",
  "linkColor",
  "backgroundColor",
  "activeColor",
  "textElementColor",
  "siteTitle",
  "textColor",
  "mainFont",
];

export const FONT_OPTIONS = [
  {
    ID: "Whitney A",
    name: "Whitney A",
  },
  {
    ID: "Roboto",
    name: "Roboto",
  },
  {
    ID: "Open Sans",
    name: "Open Sans",
  },
  {
    ID: "Lato",
    name: "Lato",
  },
  {
    ID: "Noto Sans",
    name: "Noto Sans",
  },
  {
    ID: "Merriweather",
    name: "Merriweather",
  },
  {
    ID: "Montserrat",
    name: "Montserrat",
  },
  {
    ID: "Inter",
    name: "Inter",
  },
  {
    ID: "Playfair Display",
    name: "Playfair Display",
  },
  {
    ID: "Raleway",
    name: "Raleway",
  },
  {
    ID: "Noto Serif",
    name: "Noto Serif",
  },
  {
    ID: "Ubuntu",
    name: "Ubuntu",
  },
  {
    ID: "Work Sans",
    name: "Work Sans",
  },
  {
    ID: "Fira Sans",
    name: "Fira Sans",
  },
  {
    ID: "Poppins",
    name: "Poppins",
  },
];

export const FONT_VALUE_TO_URL = {
  Roboto:
    "https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,100;0,300;0,400;0,500;0,700;0,900;1,100;1,300;1,400;1,500;1,700;1,900&display=swap",
  "Open Sans":
    "https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,300;1,400;1,500;1,600;1,700;1,800&display=swap",
  Lato: "https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,100;0,300;0,400;0,700;0,900;1,100;1,300;1,400;1,700;1,900&display=swap",
  "Noto Sans":
    "https://fonts.googleapis.com/css2?family=Noto+Sans:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  Merriweather:
    "https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,300;0,400;0,700;0,900;1,300;1,400;1,700;1,900&display=swap",
  Montserrat:
    "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  Inter:
    "https://fonts.googleapis.com/css2?family=Inter:wght@100;200;300;400;500;600;700;800;900&display=swap",
  "Playfair Display":
    "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  Raleway:
    "https://fonts.googleapis.com/css2?family=Raleway:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  "Noto Serif":
    "https://fonts.googleapis.com/css2?family=Noto+Serif:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  Ubuntu:
    "https://fonts.googleapis.com/css2?family=Ubuntu:ital,wght@0,300;0,400;0,500;0,700;1,300;1,400;1,500;1,700&display=swap",
  "Work Sans":
    "https://fonts.googleapis.com/css2?family=Work+Sans:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  "Fira Sans":
    "https://fonts.googleapis.com/css2?family=Fira+Sans:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
  Poppins:
    "https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap",
};
