# Test Tips and Tricks

## Running tests

You can run tests directly with the `vitest` command, but we also have standard commands set up for `pnpm`:

- `pnpm test`: Run all tests.
- `pnpm test:integration`: Run all integration tests.
- `pnpm test:unit`: Run all tests except integration tests.
- `pnpm test:watch`: Run all tests in watch mode, which will re-run any related tests as you update code.
- `pnpm test:ui`: Run all tests in watch mode, and open a web browser to view detailed results.

### Running specific tests

One of the biggest differences in use between Vitest and Mocha is that [`it(..., {only: true}, ...)`](https://vitest.dev/api/#test-only)
and [`describe(..., {only: true}, ...)`](https://vitest.dev/api/#describe-only) no longer works across the entire
set of tests as run via `pnpm test`. Instead, these restrict tests only within the context of the test file.
This is an intentional decision on their part, and they describe the official "workaround" in their docs:

> [!Tip]
> Sometimes it is very useful to run only tests in a certain file, ignoring all other tests from the whole test suite,
> which pollute the output. In order to do that, run Vitest with a specific file containing the tests in question.
>
> `pnpm run test interesting.test.ts`

There are two other ways to run specific tests:

- Run Vitest interactively via `pnpm test:watch` and use its menus to filter tests by regular expression.
- Run `pnpm run test -t 'regex'`, which will tell Vitest to only run tests with a description matching the regex.

Another way to run a single test is to use the [interactive debugger in your IDE](#interactive-debugging), which you
can read about below.

## Interactive Debugging

### VSCode

When you open this repository in VSCode, it should prompt you to install the
[Vitest extension](https://marketplace.visualstudio.com/items?itemName=vitest.explorer). Once the extension
is activated, you should see the little arrows in the gutter next to your tests and can click them to run, or right-click to debug.

> [!WARNING]
> It's possible that the extension will report an error complaining that your
> version of Vitest is too old. If you see this, it's due to something in your
> own environment not loading the 1.x version used in the `core` repository.
> [Make sure that `nvm` is set up properly](./dev-setup.md) and that you don't
> have an older copy of Vitest installed globally in your system-level node.

## Test Failures

### PR Test Conflicts Between Apps

> [!NOTE]
> The majority of these conflicts should hopefully now be resolved through isolated MongoDB and DynamoDB collection names.

You will occasionally find that a change you make in a package will trigger a build across multiple apps. Some of the
tests for these apps conflict with each other and start failing intermittently/unexpectedly in the PR builder when you
have no trouble getting them to pass when you run them locally.

The root cause of this issue is that some of these test start by wiping out DynamoDB or MongoDB collections, which
creates a problem when another test is also accessing that information in the shared test database. This problem will
eventually be solved properly by updating tests to [per-test context](how-to-migrate-tests-to-vitest#per-test-context),
but in the meantime, you can use the following workaround to take advantage of our caching mechanism:

- Edit the root [`package.json`](https://github.com/touchstone-id/core/blob/main/package.json) and look for the
  following code: `turbo run test --continue --concurrency=4`.
- Reduce this to `--concurrency=1` and commit/push your changes to trigger a new PR build.
- Once your tests are passing in the pull request, revert your change and return to `--concurrency=4`.
- When you push this change, the PR builder will load the successful test runs from cache instead of re-running the
  tests.

> [!WARNING]
> Do not merge any changes with the concurrency reduced to 1.

### Missing Swagger Definitions

Context needs to have swagger definitions for validations.

```tsx
import { Mocks } from "@core/test-utils";

import OpenAPI from "../swagger.json";

// ...

export const ctx = Mocks.getMockContext({
  service: "serviceName-tests",
  params: {
    OpenAPI,
    IsUnitTest: true,
  },
});
```

### Tests Hang After Passing Due to Mongo Connection Not Being Closed

Sometimes we forget to clean up our mongo connection, so you may need to add code to clean it up.

```tsx
import { afterAll } from "vitest";

import { MongoInstance } from "@core/mongo";

// ...

afterAll(async () => {
  await MongoInstance.close();
});
```
