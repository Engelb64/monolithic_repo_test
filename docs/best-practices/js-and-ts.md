---
sidebar_position: 5
description: General JS / TS programming best practices
---

# JS & TS Best Practices

### Prefer readability over conciseness

As a general guiding principal for all code, always prefer readability over terseness. It's important to always consider than reading code is harder than writing it. You as the code author will always have more context into what you are writing than the next developer trying to reason about your code. The more self documenting and clear we can make our code, the happier we'll all be as a team.

**Principles:**

- **Descriptive Names:** Use names for variables, functions, and classes that clearly describe their purpose and role. Think of them as mini-explanations within the code.
- **Meaningful Comments:** Use comments sparingly but strategically to explain non-obvious logic, edge cases, or complex algorithms. Comments should complement the code, not repeat it.
- **Functional Decomposition:** Break down complex logic into smaller, well-defined functions with focused purposes. This improves modularity and readability.
- **Self-Explanatory Code:** Strive to write code that is itself clear and concise. Favor simple expressions, avoid unnecessary abstractions, and choose readable operators and control flow structures.

### Functional decomposition

When dealing with complex conditionals and logic, consider creating smaller functions that encapsulate pieces of logic. This makes code more readable, maintainable, testable and reusable as these small functions can be exported and used elsewhere.

```ts title="✅ Good"
// Check if the username is non-empty and alphanumeric
const isValidUsername = (name: string) => /^[a-zA-Z0-9]+$/.test(name);

// Check if the password meets minimum length and complexity requirements
const isValidPassword = (password: string) => {
  return password.length >= 8 && /[0-9]/.test(password) && /[A-Z]/.test(password);
};

const createUser = (name: string, password: string) => {
  if (isValidUsername(name) && isValidPassword(password)) {
    try {
      // Create the user account
      console.log("User created successfully!", name);
    } catch (error) {
      console.error("Error creating user:", error);
    }
  } else {
    console.log("Invalid username or password. Please try again.");
  }
};
```

```ts title="❌ Bad"
const createUser = (name: string, password: string) => {
  if (
    /^[a-zA-Z0-9]+$/.test(name) &&
    password.length >= 8 &&
    /[0-9]/.test(password) &&
    /[A-Z]/.test(password)
  ) {
    try {
      console.log("User created successfully!", name);
    } catch (error) {
      console.error("Error creating user:", error);
    }
  } else {
    console.log("Invalid username or password. Please try again.");
  }
};
```

### Function naming

Function names should always begin with verbs.

**Why?**
Using verbs for functions helps clarify that the variable is assigned to a function as opposed to other data types. It also further helps clarify what the purpose of the function is. In general function names should also provide some indication of their return values.

```js title="✅ Good"
const mockUsers = makeMockUsers();
const parsedUserFormData = parseUserFormData(rawUserFormData);
```

```js title="❌ Bad"
const users = users();
const parsedFormData = formData(rawFormData);
```

### Boolean naming

Booleans should always be named to hold a binary result. You can double check naming of a boolean by adding a question mark to the end of it with the expectation of a "yes (true)" or "no (false)" answer.

```js title="✅ Best"
// "is user active?": "yes" (true) | "no" (false);
const isUserActive = checkIsUserActive(user);
```

```js title="❌ Bad"
// activeUser sounds like it is an object that holds an active user
const activeUser = checkIsUserActive(user);
```

```js title="❌ Worst"
// user?: "wut?"
const user = checkIsUserActive();
```

**Try to always prefix boolean variables to aid in binary results:**

```js title="✅ Good"
isUrlEmpty;
hasFileOpened;
hasJobStarted;
isConnectionClosed;
isLoggedIn;
canDoSomething;
```

```js title="❌ Bad"
emptyUrl;
openFile;
startJob;
closeConnection;
login;
```

**Always opt for positive values**

```js title="✅ Good"
const isLoggedIn = checkIsLoggedIn();
```

```js title="❌ Bad"
const isNotLoggedIn = !checkIsLoggedIn();
```

### Constants naming

Constants are variables that are static and should be in CAPS_CASE. This helps clarify that the variable holds values that should not change or be modified.

```js title="✅ Good"
const USER_NAME = "Jon Snow";
const ACTIVE_STATUSES = new Set(["active", "migrated", "notDeactivated"]);
```

```js title="❌ Bad"
const userName = "Jon Snow";
const activeStatuses = new Set(["active", "migrated", "notDeactivated"]);
```

### Be mindful of cognitive complexity

Cognitive complexity at a high level is a measure of how hard you code is to read and understand. This is influenced by a number of factors including:

- Poor naming
- Significant [breaks in linear flow](https://www.baeldung.com/java-cognitive-complexity#breaks-in-the-linear-flow)
- Large functions
- Unnecessary abstraction layers

Pleas see [Sonar's paper on this subject](https://www.sonarsource.com/docs/CognitiveComplexity.pdf) for more on this subject.

Lets look at an example below that includes a high cognitive complexity function and an example where we refactor to reduce complexity:

```ts title="❌ Bad"
const handlePrice = (
  product: Product,
  discount: Discount | undefined,
  promotional: boolean = false,
  couponCode?: string,
) => {
  let finalPrice = product.basePrice;
  if (discount) {
    if (discount.type === "percentage") {
      finalPrice *= 1 - discount.value;
    } else if (discount.type === "amount") {
      finalPrice -= discount.value;
    } else {
      throw new Error("Invalid discount type");
    }
  } else if (promotional) {
    finalPrice *= 0.8;
  } else if (couponCode === "SUMMER2023") {
    finalPrice *= 0.9;
  }
  return finalPrice;
};

const totalCost = handlePrice({ basePrice: 50 }, undefined, true); // Cost for promotional item
```

**Reasons for high complexity:**

- Vague function name (handlePrice) doesn't reveal specific action.
- Multiple if statements with nested logic, harder to follow.
- Four parameters, some with optional values not as final parameter and unclear purpose.
- Error handling in the middle complicates the flow.
- Magic numbers (0.8, 0.9) without context make understanding harder.
- Poor boolean naming "promotional"

```ts title="✅ Good"
const applyDiscount = (price: number, discount?: Discount) => {
  if (!discount) return price; // No discount, return original price.
  switch (discount.type) {
    case "percentage":
      return price * (1 - discount.value);
    case "amount":
      return price - discount.value;
    default:
      throw new Error("Invalid discount type");
  }
};

const calculateProductPrice = (product: Product, isPromotional: boolean) => {
  const { basePrice } = product;
  const PROMOTIONAL_DISCOUNT_FACTOR = 0.8;
  return isPromotional ? basePrice * PROMOTIONAL_DISCOUNT_FACTOR : basePrice;
};

const getFinalPrice = (product: Product, isPromotional: boolean, discount?: Discount) => {
  const basePrice = calculateProductPrice(product, isPromotional);
  return applyDiscount(basePrice, discount);
};

const cartItem = { basePrice: 50 };
const totalCost = getFinalPrice(cartItem, true); // Cost for promotional item
```

**Improvements**

- Modular functions: We split the logic into smaller, focused functions with clearer names: applyDiscount, calculateProductPrice, and getFinalPrice.
- Reduced nesting: We eliminated nested conditionals by using separate functions for discount application and promotional pricing.
- Descriptive variables and no magic numbers.
- Switch statement: Replaced nested if statements for discount types with a more organized switch statement.
- Reduced number of function parameters and moved optional parameters to the end.
- No re-assignment of basePrice in calculateProductPrice.

### Prefer early returns or error throws over nesting

Deeply nested if-else statements are notorious for making code difficult to read and maintain. We can combat this complexity by embracing early returns or throws.

```ts title="✅ Good"
function validateInput(input: string): string {
  if (input.length === 0) throw new Error("Input cannot be empty");
  if (input.includes(" ")) throw new Error("Input cannot contain spaces");
  return input.toUpperCase();
}
```

```ts title="❌ Bad"
function validateInput(input: string): string {
  if (input.length === 0) {
    throw new Error("Input cannot be empty");
  } else if (input.includes(" ")) {
    throw new Error("Input cannot contain spaces");
  } else {
    return input.toUpperCase();
  }
}
```

Another example:

```ts title="✅ Good"
const handleUserAction = (user: User, action: string) => {
  const handleLogin = () => (user.isLoggedIn ? "Already logged in" : "Logging in...");
  return action === "login" ? handleLogin() : "Invalid action";
};
```

```ts title="❌ Bad"
const handleUserAction => (user: User, action: string) {
  if (action === "login") {
    if (user.isLoggedIn) {
      return "Already logged in";
    } else {
      return "Logging in...";
    }
  } else {
    return "Invalid action";
  }
}
```

### Invert if statements

To avoid nesting consider inverting conditional statements and returning early.

```ts title="✅ Good"
if (!isActive) return;
doSomething();
```

```ts title="❌ Bad"
if (isActive) {
  doSomething();
}
```

### Avoid massively large files

Whenever possible keep file length to less than 750 lines (not including comments). Keeping files small improves ability to navigate, helps limit merge conflict surface area and helps ensure file contents are narrowly scoped.
