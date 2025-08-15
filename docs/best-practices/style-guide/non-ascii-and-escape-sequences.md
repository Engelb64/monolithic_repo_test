---
sidebar_position: 2
description: Non-ASCII and escape sequences best practices
---

# Non-ASCII Characters and Escape Sequences

## Special escape sequences

For any character that has a special escape sequence (\', \", \\, \b, \f, \n, \r, \t, \v), that sequence is used rather than the corresponding numeric escape (e.g \x0a, \u000a, or \u\{a\}). Legacy octal escapes are never used.

## Non-ASCII characters

For the remaining non-ASCII characters, use the actual Unicode character (e.g. ∞). For non-printable characters, the equivalent hex or Unicode escapes (e.g. \u221e) can be used along with an explanatory comment.

```js title="✅ Good"
// Perfectly clear, even without a comment.
const units = "μs";

// Use escapes for non-printable characters.
const output = "\ufeff" + content; // byte order mark
```

```js title="❌ Bad"
// Hard to read and prone to mistakes, even with the comment.
const units = "\u03bcs"; // Greek letter mu, 's'

// The reader has no idea what this is.
const output = "\ufeff" + content;
```

---

Shamelessly copied from Google Typescript Style Guide: [Sepcial Escape Sequences](https://google.github.io/styleguide/tsguide.html#special-escape-sequences) and [Non-ASCII Characters](https://google.github.io/styleguide/tsguide.html#non-ascii-characters).
