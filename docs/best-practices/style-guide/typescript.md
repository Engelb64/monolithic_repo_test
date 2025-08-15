---
sidebar_position: 5
description: TypeScript style and migration guide
---

# TypeScript

TL;DR; TypeScript prevents classes of bugs, errors, unintended behavior, bad assumptions, and then some. Javascript is a [strange](https://jsisweird.com/) language [filled](https://github.com/denysdovhan/wtfjs) with [tons](https://jsfuck.com/), of [pit falls](https://johnkpaul.github.io/presentations/empirejs/javascript-bad-parts/) and TypeScript helps bridge those gaps.

> According to an AirBnb postmortem analysis, around 38% of bugs would have been preventable with TypeScript.[^1]

### TypeScript Migration

We are officially migrating to TypeScript. We will do so slowly by migrating when you are changing a significant portion of a file. Do not migrate a file to typeScript if you are updating a single line or condition and migrating the file would be very time consuming.

:::info
All new code should be written in TypeScript and it should be type safe. Your code should not have anything typed as `any`
:::

#### Migration Guidelines

1. When performing a migration create types as needed for that file, and try to limit the impact of your change.
2. Types in code should not be `any`.
3. For JSX files make sure to migrate any `propTypes` to `InputTypes` and delete the `propTypes`. See react best practices.
4. If you think the work is beyond reasonable or you have doubts about the scope of the change, please contact Jon Rose or Jason Rendel.

### Writing TypeScript

When writing any new TypeScript code, the primary goals should be type safety and readability.

#### Guidelines

- Rely on implicit return types [when you can](#return-types).
- Rely on run-time narrowing, [type guards](#type-guards), and assertions.
- Favor string unions and object as const [over enums](#enums).
- Create only the types you need and leave a comment for others to build onto the type you created.

# Typing and Type Casting

### Types

### Enums

Do not use enums. Consider string unions instead or objects `as const`.

#### String Unions

```ts title="❌ Bad"
enum Status {
  Admin = "Admin",
  User = "User",
  Moderator = "Moderator",
}

declare function closeThread(threadId: number, status: Status): void;

closeThread(10, "Admin");
//              ^ 💥 This is not allowed!

closeThread(10, Status.Admin);
```

```ts title="✅ Good"
type Status = "Admin" | "User" | "Moderator";

declare function closeThread(threadId: number, status: Status): void;

closeThread(10, "Admin");
```

#### `as const`

While string unions are preferred this is acceptable and a straight forward way of migrating an existing `enum`.

```ts
const Status = {
  Admin: "Admin",
  User: "User",
  Moderator: "Moderator",
} as const;

// Values<typeof Status> yields "Admin" | "User" | "Moderator"
const closeThread = (threadId: number, status: Values<typeof Status>) => {
  // `closeThread` code.
};

closeThread(10, "Admin"); // All good!
closeThread(10, Status.User); // enum style
```

#### Why?

TypeScript enums emit extra code and prior to TypeScript 5.0, numeric enums were not type safe. Moreover, string enums are named types, which sometimes makes their usage [clunky](https://fettblog.eu/tidy-typeScript-avoid-enums/).

#### Type Guards

Use [type guards](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) to narrow types that are `unknown`.

```ts
const isPerson = (value: unknown): value is Person => {
  return value && typeof value === "object" && "name" in value;
};
```

:::tip
Prefer implicit return types over explicit return types.
:::

#### Return Types

TypeScript is able to infer types in a lot of situations and more often than not it is preferred. Relying on inferred types speeds up the process of writing TypeScript, and brings several benefits, including:

1. **Development Speed** - Avoiding the need to define return types for small functions and reducing the need to revisit them as code grows leads to faster software development with equal quality.

2. **Code Maintainability** - Defining return types add extra code that must be maintained, potentially leading to adjustments for small functions with well-defined boundaries, resulting in unnecessary complexity.

3. **Source of Truth** - When you rely on the inferred return type, the source of truth will always be your code's implementation, whatever you return, will always stick as the return type.

There are some situations where it is desireable to define a return type:

##### Narrowing return types

A common scenario, is when you define "action creator" functions that return a store's action (Redux or not).

```ts
type SuccessAction<T> = {
  type: "SUCCESS_FETCH";
  payload: T;
};

const successAction = <T>(payload: T): SuccessAction<T> => {
  return {
    type: "SUCCESS_FETCH",
    payload,
  };
};
```

There are actually 2 reasons to define the return type here:

1. If we don't define it, the type property will be string instead of the literal `"SUCCESS_FETCH"`.
2. It makes way more sense to see `SuccessAction` as the return type, instead of a generic object.

##### Complex Unions

When functions get large and with many branches, often the implicit return type can be a very ugly and a complex union of objects or other types. In such cases it's preferable to explicitly define a return type. Let's look at the example below.

```ts
type Action = "CLOSE_TODO" | "CREATE_TODO";

// This leads to a pretty loose union of return types ❌
const handleTodo = (action: Action) => {
  switch (action) {
    case "CLOSE_TODO":
      return {
        status: "closed" as const,
        closedTimestamp: Date.now(),
      };
    case "CREATE_TODO":
      return {
        status: "new" as const,
        createTimeStamp: Date.now(),
      };
  }
};
```

As we add more branches to the code above we can see there are more possibilities to return the wrong type.

We can explicitly define the return type to resolve this:

```ts
// with defined return type ✅
type TodoState =
  | {
      status: "closed";
      closedTimestamp: number;
    }
  | {
      status: "new";
      createTimeStamp: number;
    };

type Action = "CLOSE_TODO" | "CREATE_TODO";

const handleTodo = (action: Action): TodoState => {
  switch (action) {
    case "CLOSE_TODO":
      return {
        status: "closed" as const,
        closedTimestamp: Date.now(),
      };
    case "CREATE_TODO":
      return {
        status: "new" as const,
        createTimeStamp: Date.now(),
      };
  }
};
```

Now, in this scenario we have some advantages over the implicit return:

1. We cannot define an impossible state, like having an `open` status and the `closedTimestamp` defined.
2. Not allowing typos in the returned objects.
3. More scalable as the functions grow in size/complexity.

##### Libraries

If you are creating a library, the expectation is that for every function you publicly expose, you should explicitly define and export a return type. The reasons being:

1. Consumers should be able to import and utilize the return type of a function in order to effectively reuse and compose the library's functionalities.

2. Having a well-defined return type "name" saves developers time and eliminates the need to constantly refer to type definition files.

### Interfaces

Do not use interfaces. This is enforced by ESlint.

## Type Casting

Avoid type casting to `any` or `unknown` when possible. If necessary, prefer `unknown` because the `any` type allows assignment into any other type and dereferencing any property. More often than not, this unnecessary and undesired behavior.

### `unknown`

:::tip
`unknown` is safer since it will not allow dereferencing arbitrary properties.
:::

Prefer `unknown` over `any`.

```ts title="✅ Good"
// Can assign any value (including null or undefined) into this but cannot
// use it without narrowing the type or casting.
const val: unknown = value;
```

```ts title="❌ Bad"
const danger: any = value; /* result of an arbitrary expression */
danger.whoops(); // This access is completely unchecked!
```

### `any`

:::danger
TypeScript's `any` type is a super and subtype of all other types, and allows dereferencing all properties. As such, `any` is dangerous - it can mask severe programming errors, and its use undermines the value of having static types in the first place.
:::

Consider not using `any`. In circumstances where you want to use `any`, consider one of:

- Provide a more specific type.
- Use `unknown`, [see above](#unknown).
- Suppress the lint warning and document why.

## Object Access

Do not use bracket notation, `foo['bar']`, to access properties of an object or to by-pass visibility of properties of a class.

```ts title="❌ Bad"
class Thing {
  private foo;
}

const foo = {
  bar: "baz",
};

Thing["foo"]; // by-passes visibility of a property!
foo["something"]; // can access any value, unchecked!
```

## `@ts-ignore`

Do not use `@ts-ignore` nor the variants `@ts-expect-error` or `@ts-nocheck`.

### Why?

They superficially seem to be an easy way to fix a compiler error, but in practice, a specific compiler error is often caused by a larger problem that can be fixed more directly.

For example, if you are using `@ts-ignore` to suppress a type error, then it's hard to predict what types the surrounding code will end up seeing. For many type errors, the advice in how to best use any is useful.

### Testing

You may not use `@ts-expect-error` in unit tests. Instead, consider one of:

- When testing APIs that need to deal with unchecked values at runtime, add casts to the expected type or to `any` and add an explanatory comment. This limits error suppression to a single expression.
- Suppress the lint warning and document why.

## Further reading

- [10 Insights from Adopting TypeScript at Scale](https://www.bloomberg.com/company/stories/10-insights-adopting-typescript-at-scale/)

---

[^1]: [Adopting TypeScript at Scale | JSConf Hawaii 2019](https://www.youtube.com/watch?v=P-J9Eg7hJwE)
