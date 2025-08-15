---
sidebar_position: 4
description: Linting rules overview and guide for new additions
---

# Rules

Lint rules for eslint can be found in [`@core/eslint-config`](https://github.com/touchstone-id/core/tree/03b29e03d1ac520cef5d1eb258a0259f0fcf5904/packages/eslint)

There are several baseline rule sets we extend and modify as needed, namely `"eslint:recommended"` `"plugin:unicorn/recommended"`, `plugin:@typescript-eslint/stylistic` and `"plugin:@typescript-eslint/recommended",`. Please refer to the [base config](https://github.com/touchstone-id/core/blob/3002e4a02a02701e26818c7a6e3eac03d1c756d5/packages/eslint/base.js) for the most up to date representation.

### Linting by file type

It is important to only apply rule sets to their appropriate file extensions and/or file types. For instance we only apply testing rules to files that match the glob `**/.test./**`. Similarly we only apply typescript specific rules to `.ts` and `.tsx` files. This helps improve performance of eslint and limits false positives for file types those rules should not be concerned with.

### Addition of new rules

The addition of new rules should have general consensus from developers and final approval from engineering leadership. The process of adding new rules should include the following steps:

- Create a pull request with the rule change in the appropriate configuration (base.js if global or a leaf config if more specific to a project).
- Explain the reasoning behind the rule addition in PR comments along with an example of "correct" vs "incorrect".
- Provide stats of how many errors the new rule would surface and if any are auto-fixable.
- Include any call outs to potential risks of the newly added modifications
- At the root of the monorepo run `pnpm turbo lint:all` to auto-fix where appropriate.
