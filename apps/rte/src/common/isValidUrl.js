/**
 * Checks if the URL is valid
 * @param {string | null | undefined} url - url to validate
 * @returns {boolean} - if the url is valid
 */
export const isValidURL = (url) => {
  if (!url) return false;
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
};
