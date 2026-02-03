// Allow Jest to write on navigator.language, which is read-only.
Object.defineProperty(
  window.navigator,
  "language",
  // eslint-disable-next-line unicorn/no-unreadable-iife
  ((value) => ({
    get: () => value,
    // eslint-disable-next-line id-length
    set: (v) => {
      // eslint-disable-next-line no-param-reassign
      value = v;
    },
  }))(window.navigator.language),
);
