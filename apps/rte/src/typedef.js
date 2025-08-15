/**
 * Builds the orderable nav menu list
 * @typedef OrderedMenuLink
 * @type {object}
 * @property {string} name - Text to render for the link
 * @property {string} path - Menu item path for routing
 * @property {('INTERNAL' | 'EXTERNAL')} type - is the path an internal or external link
 * @property {('SELF' | 'BLANK')} target - should the link route in the current tab or open new tab
 */

/**
 * AppBranding Context Type
 * @typedef AppBrandingContextValue
 * @type {object}
 * @property {string} appBrandingLogo - App branding logo
 * @property {string} appBrandingFavicon - App branding favicon
 * @property {string} lastChangedDate - last time branding was changed
 * @property {string} mainFont - App main font
 * @property {string} lastUpdatedBy - name of the user who last changed the branding
 * @property {function(object):void} updateBranding - updates branding
 * @property {string} logoLinkAddress - where to send users who click the logo
 * @property {OrderedMenuLink[]} navLinks - Ordered app branding nav links
 * @property {string} [brandingOrgId] - branding org id
 */
