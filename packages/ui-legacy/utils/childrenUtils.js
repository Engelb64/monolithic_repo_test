// Source: https://github.com/Semantic-Org/Semantic-UI-React/blob/master/src/lib/childrenUtils.js
import { Children } from "react";
import _find from "lodash/find";
import _some from "lodash/some";

/**
 * Determine if child by type exists in children.
 * @param {Object} children The children prop of a component.
 * @param {string|Function} type An html tag name string or React component.
 * @returns {Boolean}
 */
const someByType = (children, type) => _some(Children.toArray(children), { type });

/**
 * Find child by type.
 * @param {Object} children The children prop of a component.
 * @param {string|Function} type An html tag name string or React component.
 * @returns {undefined|Object}
 */
const findByType = (children, type) => _find(Children.toArray(children), { type });

/**
 * Tests if children are nil in React and Preact.
 * @param {Object} children The children prop of a component.
 * @returns {Boolean}
 */
const isNil = (children) =>
  children === null || children === undefined || (Array.isArray(children) && children.length === 0);

const childrenUtils = {
  someByType,
  findByType,
  isNil,
};

export { childrenUtils };
