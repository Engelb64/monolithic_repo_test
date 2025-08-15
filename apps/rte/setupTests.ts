/* eslint-disable @typescript-eslint/ban-ts-comment */

import "@testing-library/jest-dom";
import "regenerator-runtime/runtime";
import "jest-styled-components";

import fetch from "jest-fetch-mock";

fetch.enableMocks();

global.URL.createObjectURL = jest.fn();
global.URL.revokeObjectURL = jest.fn();

jest.mock("pdfjs-dist", () => ({
  getDocument: jest.fn(() => ({
    promise: Promise.resolve({}),
  })),
  GlobalWorkerOptions: {},
}));

// Mocking shadow dom until we are able to update jest to >= 26
// @ts-ignore
global.DocumentFragment = class DocumentFragment extends Node {};
// @ts-ignore
global.ShadowRoot = class ShadowRoot extends DocumentFragment {};
// Mocking IntersectionObserver until we are able to update jest to >= 26
// @ts-ignore
window.IntersectionObserver = class IntersectionObserver {
  constructor() {}

  observe() {}

  unobserve() {}

  disconnect() {}
};
// Mocking ResizeObserver until we are able to update jest to >= 26
global.ResizeObserver = class {
  // eslint-disable-next-line class-methods-use-this
  observe() {}

  // eslint-disable-next-line class-methods-use-this, function-name/starts-with-verb
  unobserve() {}

  // eslint-disable-next-line class-methods-use-this
  disconnect() {}
};
// Mocking MutationObserver until we are able to update jest to >= 26
if (window.MutationObserver === undefined) {
  window.MutationObserver = class {
    // eslint-disable-next-line class-methods-use-this
    observe() {}

    // eslint-disable-next-line class-methods-use-this
    disconnect() {}

    // eslint-disable-next-line class-methods-use-this
    takeRecords() {
      return [];
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}
if (!document.body.insertAdjacentElement) {
  document.body.insertAdjacentElement = function (position, element) {
    if (position === "beforebegin") {
      this.parentNode?.insertBefore(element, this);
    } else if (position === "afterbegin") {
      this.insertBefore(element, this.firstChild);
    } else if (position === "beforeend") {
      this.appendChild(element);
    } else if (position === "afterend") {
      this.parentNode?.insertBefore(element, this.nextSibling);
    }
    return element;
  };
}
