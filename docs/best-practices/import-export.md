---
sidebar_position: 3
description: Recommended practices for import / exporting modules
---

# Imports & Exports

### Barrel files

In JavaScript (or TypeScript), a barrel file (conventionally named index.ts) is a way to consolidate the exports of multiple modules into a single convenient module that can be imported using a single import statement.
They provide good developer ergonomics and limit import statement lines.

If you see lots of the same import from the same directory consider using a barrel export:

```tsx
import { Button } from "@core/ui-legacy/Button";
import { Input } from "@core/ui-legacy/Input";
```

**Barrel file example:**

```tsx
// @core/ui-legacy - index.ts
export { Button } from "./Button";
export { Input } from "./Input";

// @core/rte
import { Button, Input } from "@core/ui-legacy"`
```

Although barrel files are generally encouraged there are a few considerations that need to be made namely that barrel files are not able to be tree shaken in Vite development mode. This is because Vite prioritizes fast development feedback through HMR and tree shaking barrel files requires static analysis. Although not typically a real world issue, this becomes problematic if the barrel file grows drastically in size. Barrel files are ok as long as they are kept slim and there is awareness of their import cost in development mode. Consider using [import cost plugin](https://marketplace.visualstudio.com/items?itemName=wix.vscode-import-cost) or a [bundle analyzer](https://www.npmjs.com/package/vite-bundle-visualizer) to see the cost of imports.

**Example of an export that should not be included in a barrel file**

```jsx
// index.ts
export { Button } from "./Button";
export { Input } from "./Input";
// If icons is very large, consider moving icons out of this index.ts
// and instead import icons directly `import MyIcon from "@icons/MyIcon"`
export * from "./Icons";
```

### Import and Export Style

Prefer named imports and exports as this prevents unintended misnaming of modules across the codebase.

```tsx
// myFunction.ts
export const myFunction = () => {}

// otherFile.ts
import { myFunction } from "./myFunction";
```

### Avoid wildcard imports and exports

Wild card imports / exports obscures the containing contents and can encourage files with many exports (something that should generally be avoided). There are cases where wildcard import / export might make sense but should only be reached for as a last resort.

```tsx
// good
import { filterCards } from "./fitercards";
// bad
import * as BucketForManyItems from "./myGiantBucketFile";
```

### Never use default import from large libraries

:::danger
Using a default import from a package like lodash loads the entire library and cannot be tree-shaken in production
:::

To further check import cost consider using [bundlephobia](https://bundlephobia.com/) or [import cost](https://marketplace.visualstudio.com/items?itemName=wix.vscode-import-cost) vscode plugin. Note import cost plugin does not take into account the tree-shaken size post production build.

```tsx
// Worst, cannot be tree-shaken in production build
import _ from "largeLibrary";

// Better, tree-shaken in production build
import * as _ from "largeLibrary";

// Best (should be default choice), tree-shaken in production build
import { someFunction } from "largeLibrary";

// Alternative, for very large libraries that might slow down development mode
// This import only includes "some function" both in development mode and production builds
import someFunction from "largeLibrary/someFunction";
```
