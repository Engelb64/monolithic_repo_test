---
sidebar_position: 4
description: Best practices and call outs for writing maintainable, performant React code
---

# React

The majority of our React rules and practices are encompassed in our lint configuration. The below additions are meant to take over where our linting leaves off and can be expanded as needed.

### Do not define components within components

Creating components inside components (nested components) will cause React to throw away the state of those nested components on each re-render of their parent. React reconciliation performs element type comparison with reference equality. The reference to the same element changes on each re-render when defining components inside the render block. This leads to complete recreation of the current node and all its children. As a result the virtual DOM has to do extra unnecessary work and possible bugs are introduced.

### Be mindful of premature optimization

Memoizing through use of `useCallback` and `useMemo` is not free. Before reaching for these hooks ask yourself the following questions:

- Is the value a JS primitive? (Numbers, Strings, Booleans, Undefined, Null, BigInt, Symbol)? If so these values are already referentially stable across renders and do not need memoization.
- Is the calculation inexpensive? If you are memoizing a function that iterates over a small static dataset it's likely not worth memoizing. The overhead of optimization and hit to readability will likely not outweigh the cons. The React docs has a [fantastic overview](https://react.dev/learn/you-might-not-need-an-effect#how-to-tell-if-a-calculation-is-expensive) on what counts as "expensive".
- Are you memoizing for referential stability? If so please consider using a React ref instead or move the value or function outside of the component scope.

:::warning
Even if you are passing referentially stable props to a child component, if that child component itself is not wrapped with `memo` all of that work will not prevent a re-render of the child if its parent re-renders.
:::

#### Appropriate uses for `useCallback` or `useMemo`:

**useCallBack**

- If there is a need to pass a referentially stable function to a child component in an effort to prevent that child from re-rendering. As a reminder, this will only work if that child is wrapped with `memo`.
- If the function is ["expensive"](https://react.dev/learn/you-might-not-need-an-effect#how-to-tell-if-a-calculation-is-expensive) and will be called multiple times with the same dataset.

:::info
useState setter functions are referentially stable by default and can be safely passed to child components.

```tsx
// setMyValue is stable across renders
const [myValue, setMyValue] = useState();
```

:::

**useMemo**

- If you need to derive a value from a computationally expensive calculation.
- If you need a referentially stable non-primitive value and are unable to use a React ref.

### You likely do not need useEffect

From the [React docs on this subject](https://react.dev/learn/you-might-not-need-an-effect):

> "Effects are an escape hatch from the React paradigm. They let you “step outside” of React and synchronize your components with some external system like a non-React widget, network, or the browser DOM. If there is no external system involved (for example, if you want to update a component’s state when some props or state change), you shouldn’t need an Effect. Removing unnecessary Effects will make your code easier to follow, faster to run, and less error-prone."

:::info
Although too heavy for this guide, we highly encourage [reading through the entire article on this matter](https://react.dev/learn/you-might-not-need-an-effect) as effects are often used unnecessarily.
:::

**Overview:**

- [If you can calculate something during render, you don’t need an Effect](https://react.dev/learn/you-might-not-need-an-effect#how-to-remove-unnecessary-effects).
- [To cache expensive calculations, add useMemo instead of useEffect](https://react.dev/learn/you-might-not-need-an-effect#caching-expensive-calculations).
- [To reset the state of an entire component tree, pass a different key to it.](https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes)
- [To reset a particular bit of state in response to a prop change, set it during rendering.](https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
- [Code that runs because a component was displayed should be in Effects, the rest should be in events.](https://react.dev/learn/you-might-not-need-an-effect#sharing-logic-between-event-handlers)
- [If you need to update the state of several components, it’s better to do it during a single event.](https://react.dev/learn/you-might-not-need-an-effect#notifying-parent-components-about-state-changes)
- [Whenever you try to synchronize state variables in different components, consider lifting state up.](https://react.dev/learn/you-might-not-need-an-effect#notifying-parent-components-about-state-changes)
- [You can fetch data with Effects, but you need to implement cleanup to avoid race conditions.](https://react.dev/learn/you-might-not-need-an-effect#fetching-data)

### Prefer smaller composable components

The beauty of React lies in its composability, which is only made possible if components are small enough to be reused. Try to avoid monolithic components that have limited use and are hard to test. Instead opt for smaller, more reusable components that are easier to maintain.

### Make use of "children" where possible

Making use of the "children" prop can help make components more reusable and prevent re-renders. Because the "children" prop is referentially stable, children will not re-render when their parents do.

```tsx
type GridProps = {
  children: ReactNode;
};

const Grid = ({ children }: GridProps) => {
  const [number, setNumber] = useState(0);

  const handleIncrement = () => setNumber((prevNumber) => prevNumber + 1);

  <section>
    <h1>Grid {number}</h1>
    // children will not re-render on button click
    {children}
    <button onClick={handleIncrement}>Increment</button>
  </section>;
};

const OuterComponent = () => {
  <Grid>
    // GridItem will not re-render if Grid does
    <GridItem />
  </Grid>;
};
```

### Exhaustive deps for useEffect

It's critically important that `useEffect`s include required dependencies. We make use of the [exhaustive deps eslint rule](https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md) to aid in this. Please make sure all dependencies are included and avoid `eslint-disables`.

:::danger
Although you may see existing exhaustive deps errors in current code, do not address these as they may introduce new bugs.
:::

### Do not use FC or VFC when typing components

FC and VFC generic TS helper types are being [removed in future react versions](https://github.com/facebook/create-react-app/pull/8177). Instead opt for adding children if needed to your component prop types.

```tsx
type MyComponentProps = {
  children: ReactNode;
  label: string;
};

const MyComponent = ({ children, label }: MyComponentProps) => {
  ///
};
```

### Use colors from theme object

Utilize colors in our `Colors` theme object in place of color hexes.

```tsx
import Colors from "@core/ui-legacy/themes/colors";

const ErrorMessage = styled.div`
  color: ${Colors.danger_red};
  font-size: 0.75rem;
`;
```

:::warning
`Colors` object should be used with the exception of our Avatar component due to a known bug with mobile clients
:::

### Do not use document selectors in React components

Instead of using document selectors `document.querySelector()`, rely of React refs.

### Use semantic HTML

Using semantic HTML is a good idea for several reasons:

1. Accessibility: Semantic tags convey the meaning of your content to assistive technologies like screen readers, allowing everyone to access and understand your site.

2. Maintainability: Using clear and consistent tags makes your code easier to understand and manage, both for you and future developers.

3. Readability: Semantic tags visually convey the structure of your content, making it easier for users to scan and understand your pages.

[This is a good cheat sheet of semantic elements](https://learntheweb.courses/topics/html-semantics-cheat-sheet/)
