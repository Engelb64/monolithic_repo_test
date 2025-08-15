---
sidebar_position: 2
description: Best practices for writing React unit tests
---

# React

For unit tests, we use a combination of [Jest](https://jestjs.io/) for test assertions and [React Testing Library](https://testing-library.com/) for testing React-specific functionality.

### FE testing philosophy

There is nothing worse than brittle tests that consistently surface false positives. React testing library is driven by an important guiding principal to prevent that nightmare.

> The more your tests resemble the way your software is used, the more confidence they can give you.

In other words, tests should never be about implementation details but instead ensure that user interactions result in a consistent experience regardless of the underlying technology or code.

:::tip
**In general focus on testing use cases not code.**
:::

### What to test

When considering what to test, it's often helpful to think of the cross sections between scope, reliability, and usefulness. In React terms, this would apply to how high in the component tree you would want to write your test.

Too large of a scope covers lots of surface area but poses a maintainability nightmare. Too narrow of a scope provides minimal benefit but easier to maintain tests. In an ideal scenario you would strike a balance between both.

It's often helpful to first think of critical user flows you'd like to test and then select a point in the component tree that is _just_ high enough to cover that flow.

For more [in depth considerations](https://kentcdodds.com/blog/how-to-know-what-to-test) we recommend this Kent C. Dodds article.

### Selectors

Choosing the right selectors is especially important in creating stable tests that mimic user behavior. As a general rule of thumb, it's best to try to select items that represent what a user would see.

```js title="✅ Good"
const button = screen.getByRole("button", name: /apply/i);
```

```js title="❌ Bad"
const button = document.getElementById("apply-button");
```

The below hierarchy of selectors taken from the [React Testing Library](https://testing-library.com/docs/queries/about/#priority) docs should be followed.

1. **Queries Accessible to Everyone:** Queries that reflect the experience of
   visual/mouse users as well as those that use assistive technology.
   1. `getByRole`: This can be used to query every element that is exposed in
      the
      [accessibility tree](https://developer.mozilla.org/en-US/docs/Glossary/AOM).
      With the `name` option you can filter the returned elements by their
      [accessible name](https://www.w3.org/TR/accname-1.1/). This should be your
      top preference for just about everything. There's not much you can't get
      with this (if you can't, it's possible your UI is inaccessible). Most
      often, this will be used with the `name` option like so:
      `getByRole('button', {name: /submit/i})`. Check the
      [list of roles](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/ARIA_Techniques#Roles).
   1. `getByLabelText`: This method is really good for form fields. When
      navigating through a website form, users find elements using label text.
      This method emulates that behavior, so it should be your top preference.
   1. `getByPlaceholderText`:
      [A placeholder is not a substitute for a label](https://www.nngroup.com/articles/form-design-placeholders/).
      But if that's all you have, then it's better than alternatives.
   1. `getByText`: Outside of forms, text content is the main way users find
      elements. This method can be used to find non-interactive elements (like
      divs, spans, and paragraphs).
   1. `getByDisplayValue`: The current value of a form element can be useful
      when navigating a page with filled-in values.
1. **Semantic Queries:** HTML5 and ARIA compliant selectors. Note that the user
   experience of interacting with these attributes varies greatly across
   browsers and assistive technology.
   1. `getByAltText`: If your element is one which supports `alt` text (`img`,
      `area`, `input`, and any custom element), then you can use this to find
      that element.
   1. `getByTitle`: The title attribute is not consistently read by
      screenreaders, and is not visible by default for sighted users.
1. **Test IDs**
   1. `getByTestId`: The user cannot see (or hear) these, so this is only
      recommended for cases where you can't match by role or text or it doesn't
      make sense (e.g. the text is dynamic).

:::tip
An easy way to discover all queryable aria elements on screen is to add `screen.getAllByRole("");` to a test and view your console output.
:::

### Use userEvent in place of fireEvent

> [user-event](https://github.com/testing-library/user-event) allows you to describe a user interaction instead of a concrete event. It adds visibility and interactability checks along the way and manipulates the DOM just like a user interaction in the browser would. It factors in that the browser e.g. wouldn't let a user click a hidden element or type in a disabled text box.
> This is [why you should use user-event](https://ph-fritsche.github.io/blog/post/why-userevent) to test interaction with your components.

```js title="✅ Good"
const button = await userEvent.click(screen.getByRole("button", { name: /click me!/i }));
```

```js title="❌ Bad"
const button = fireEvent.click(screen.getByRole("button", { name: /click me!/i }));
```

### use "screen" in place of render return

Avoid destructuring query functions from the render method, use screen instead. You won't have to keep the render call destructure up-to-date and you will be able to rely on editor intellisense.

```tsx title="✅ Good"
import { render, screen } from "@testing-library/react";

render(<Example />);
const errorMessageNode = screen.getByRole("dialog");
```

```tsx title="❌ Bad"
import { render } from "@testing-library/react";

const { getByRole } = render(<Example />);
const errorMessageNode = getByRole("alert");
```

### Avoid leaky tests

All test cases should have the same result independent of where they are in a suite. This means it is critically important for tests not to share state. Be sure to use `beforeEach` or `afterEach` to clean up any operations that may have downstream effects. This may include `setTimeout`'s open connections that were not closed in an effect cleanup or document event listeners that were not removed.

### Match mock data inputs with expected outputs

It's common practice to mock a query return value or props to matching DOM elements. Because we are testing a 1:1 relationship between inputs and outputs, it's best to use a shared variable.

```tsx title="✅ Good"
const USER_NAME = "Jon Snow";
render(<Example user={USER_NAME} />);
const errorMessageNode = screen.getByRole("checkbox", { name: USER_NAME });
```

```tsx title="❌ Bad"
render(<Example user="Jon Snow" />);
const errorMessageNode = screen.getByRole("checkbox", { name: "Jon Snow" });
```

### Reduce boilerplate with it.each

For test cases that require checking many combinations of inputs prefer `it.each` to reduce boiler plate.

```js
  it.each([
    "Paid - Indirect",
    "Paid - Direct",
    "Payment Error",
    "Pending Payment",
    "Pending Transfer",
    "Denied Payment",
    "Unpaid",
  ])(`should search by %s flag`, async (flag) => {
    // Checks for "flag" below
```

### Avoid increasing timeouts for tests

Needing to increase test timeout thresholds is often a sign of a memory leak or performance issues that need to be addressed. Use this as a red herring to investigate slow test performance. The global setting for test timeout threshold can be found in [jest.config.json](https://github.com/touchstone-id/core/blob/4a861ace0c71dc2b67e71b7fb9480270605fc032/apps/rte/jest.config.json).

### Do not use empty "waitFor" functions

Instead of using an empty "waitFor" to move the test forward a render, add a test assertion to improve test coverage and provide clarity as to what is happening.

```js title="✅ Good"
await waitFor(() => expect(onComplete).toHaveBeenCalled());
```

```js title="❌ Bad"
await waitFor(() => {});
```

:::warning
`wait()` has been deprecated, use `waitFor` instead
:::

### Do not use setTimeout or equivalents in tests

Avoid using `setTimeout` or other utilities that delay code execution in tests. These are often unnecessary and diminish the benefits of fast execution with unit tests.

### Test cases should read as sentences

To improve readability and consistency, incorporate the words "should" or "should not" into your unit test assertion description.

```js title="✅ Good"
it("should reset form after submission", () => {
  // assertions
});

it("should not reset form if error", () => {
  // assertions
});
```

```js title="❌ Bad"
it("check reset form after submission", () => {
  // assertions
});
```

### Specific test cases should be nested in describe blocks that include the component name

```js
describe("<UserForm />", () => {
  it("should reset form after submission", () => {
    // assertions
  });
});
```

### Test files should be the name of the tested component or function and end in ".test"

Tests files should also match the casing for their respective component or function. For a test that covers `<UserForm />` in `UserForm.tsx`, the test file should be named `UserForm.test.tsx`. For a React hook test that covers `useUserForm.ts`, the test file should be `useUserForm.test.ts`.

### Tests should be within a `__tests__` folder at the level of the modules it is testing

```
/user-form
   index.ts
   UserForm.tsx
   /__tests__
      UserForm.test.tsx
```

### For components that need providers, create a shareable wrapped component

```tsx
const USER_NAME = "Jon Snow";

const WrappedUserForm = ({ userName }: { userName: string }) => {
  return (
    <AuthProvider>
      <UserForm userName={userName} />
    </AuthProvider>
  );
};

it("should reset form after submission", () => {
  render(<WrappedUserForm userName={USER_NAME} />);
  // assertions
});

it("should prevent submission with missing fields", () => {
  render(<WrappedUserForm userName={USER_NAME} />);
  // assertions
});
```
