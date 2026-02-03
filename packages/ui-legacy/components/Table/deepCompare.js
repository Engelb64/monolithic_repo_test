/* eslint-disable id-length */
/* eslint-disable function-name/starts-with-verb */
/* eslint-disable no-self-compare */
/* eslint-disable no-plusplus */
/* eslint-disable eqeqeq */
const { isArray } = Array;
const keyList = Object.keys;
const hasProp = Object.prototype.hasOwnProperty;
const hasElementType = typeof Element !== "undefined";

function equal(a, b) {
  // fast-deep-equal index.js 2.0.1
  if (a === b) return true;

  if (a && b && typeof a === "function" && typeof b === "function") {
    return `${a}` == `${b}`;
  }

  if (a && b && typeof a === "object" && typeof b === "object") {
    const arrA = isArray(a);
    const arrB = isArray(b);
    let i;
    let key;

    if (arrA && arrB) {
      const { length } = a;
      if (length != b.length) return false;
      for (i = length; i-- !== 0; ) if (!equal(a[i], b[i])) return false;
      return true;
    }

    if (arrA != arrB) return false;

    const dateA = a instanceof Date;
    const dateB = b instanceof Date;
    if (dateA != dateB) return false;
    if (dateA && dateB) return a.getTime() == b.getTime();

    const regexpA = a instanceof RegExp;
    const regexpB = b instanceof RegExp;
    if (regexpA != regexpB) return false;
    if (regexpA && regexpB) return a.toString() == b.toString();

    const keys = keyList(a);
    const { length } = keys;

    if (length !== keyList(b).length) return false;

    for (i = length; i-- !== 0; ) if (!hasProp.call(b, keys[i])) return false;
    // end fast-deep-equal

    // start react-fast-compare
    // custom handling for DOM elements
    if (hasElementType && a instanceof Element) return false;

    // custom handling for React
    for (i = length; i-- !== 0; ) {
      key = keys[i];
      // React-specific: avoid traversing React elements' _owner.
      //  _owner contains circular references
      // and is not needed when comparing the actual elements (and not their owners)
      // .$$typeof and ._store on just reasonable markers of a react element
      if ((key !== "_owner" || !a.$$typeof) && !equal(a[key], b[key])) return false;
    }
    // end react-fast-compare

    // fast-deep-equal index.js 2.0.1
    return true;
  }

  return a !== a && b !== b;
}
// end fast-deep-equal

export default (a, b) => {
  try {
    return equal(a, b);
  } catch (error) {
    if (error.message?.match(/stack|recursion/i) || error.number === -2146828260) {
      // warn on circular references, don't crash
      // browsers give this different errors name and messages:
      // chrome/safari: "RangeError", "Maximum call stack size exceeded"
      // firefox: "InternalError", too much recursion"
      // edge: "Error", "Out of stack space"
      // eslint-disable-next-line no-console
      console.warn(
        "Warning: react-fast-compare does not handle circular references.",
        error.name,
        error.message,
      );
      return false;
    }
    // some other error. we should definitely know about these
    throw error;
  }
};
