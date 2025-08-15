---
title: General
sidebar_position: 1
description: Testing best practices.
---

# Testing

Testing code is not production-code. It should be short, dead-simple, flat, and delightful to work with. One should look at a test and get the intent instantly.

## Test Structure

### Naming

A test report should tell whether the test satisfies the requirements for the people who are not necessarily familiar with the code, such as the tester, the DevOps engineer who is deploying, and the future you two years from now. This can be achieved best if the tests speak at the requirements level and include 3 parts:

1. What is being tested? For example, the `ProductsService.addNewProduct` method.

2. Under what circumstances and scenario? For example, no price is passed to the method.

3. What is the expected result? For example, the new product is not approved.

Otherwise: A deployment just failed, a test named “Add product” failed. Does this tell you what exactly is malfunctioning?

```ts title="✅ Good"
// 1. Unit under test
describe("Products Service", () => {
  // 2. Scenario
  describe("Add new product", () => {
    // 3. Expectation
    it("should set the product status to pending approval, when no price is specified", () => {
      const newProduct = new ProductService().add(...);
      expect(newProduct.status).toBe("pendingApproval");
    });
  });
});
```

```ts title="❌ Bad"
// 1. Does not describe what service is being tested
describe("Service", () => {
  // 2. Scenario is hard to understand and provides no context
  describe("Add", () => {
    // 3. No expectation for the test is defined!
    it("pendingApproval", () => {
      const newProduct = new ProductService().add(...);
      expect(newProduct.status).toBe("pendingApproval");
    });
  });
});
```

### AAA pattern

Each individual test should be structured in 3 distinct parts, arrange, act, and assert. This provides a predictable structure that allows your brain to spend less cycles processing the test.

#### Arrange

All the setup code to bring the system to the scenario the test aims to simulate. This might include instantiating the unit under test constructor, adding DB records, mocking/stubbing on objects, creating spies, and any other preparation code.

#### Act

Execute the test. Typically this is one line of code.

#### Assert

Ensure that the result satisfies the expectation. Also, usually one line of code.

```ts title="✅ Good"
describe("Customer classifier", () => {
  it("should be classified as premium, when the customer spends more than $500", () => {
    // Arrange
    const customerToClassify = { spent: 505, joined: new Date(), id: 1 };
    const DBStub = vi
      .spyOn(dataAccess, "getCustomer")
      .mockReturnValue({ id: 1, classification: "regular" });

    // Act
    const receivedClassification = customerClassifier.classifyCustomer(customerToClassify);

    // Assert
    expect(receivedClassification).toMatch("premium");
  });
});
```

```ts title="❌ Bad"
// No separation, one big block statement, hard to read and interpret.
it("should be classified as premium", () => {
  const customerToClassify = { spent: 505, joined: new Date(), id: 1 };
  const DBStub = vi
    .spyOn(dataAccess, "getCustomer")
    .mockReturnValue({ id: 1, classification: "regular" });
  const receivedClassification = customerClassifier.classifyCustomer(customerToClassify);
  expect(receivedClassification).toMatch("premium");
});
```

## Test Doubles

Before creating a mock, stub, or spy, always ask yourself: Am I using it to test functionality that appears, or could appear, in the requirements document?

If not, it’s a white-box testing smell.

For example, if you want to test that your app behaves reasonably well when the payment service is down, you might stub the payment service and trigger some ‘No Response’ return to ensure that the unit under test returns the right value. This checks our application's behavior/response/outcome under certain scenarios. You might also use a spy to assert that an email was sent when that service is down — this is again a behavioral check which is likely to appear in a requirements doc (“Send an email if payment couldn’t be saved”). On the flip side, if you mock the Payment service and ensure that it was called with the right JavaScript types — then your test is focused on internal things that have nothing to do with the application functionality and are likely to change frequently.

### Mocks focus on internal implementation

```ts title="❌ Bad"
it("should ensure data access layer (DAL) was called once, with the right product and configuration, when a valid product is about to be deleted", async () => {
  // Assume we already added a product.
  const dataAccessMock = vi.mock(DAL);
  // hmmm BAD: We are only testing the internals here, not any side-effects.
  dataAccessMock
    .expect("deleteProduct")
    .toHaveBeenCalledWith(DBConfig, theProductWeJustAdded, true, false);

  new ProductService().deletePrice(theProductWeJustAdded);
  dataAccessMock.verify();
});
```

```ts title="✅ Good"
it("should ensure data access layer (DAL) was called once, with the right product and configuration, when a valid product is about to be deleted", async () => {
  // Assume we already added here a product.
  const spy = vi.spyOn(Emailer.prototype, "sendEmail");
  new ProductService().deletePrice(theProductWeJustAdded);
  // hmmm OK: we deal with internals? Yes, but as a side effect of testing the requirements (sending an email).
  expect(spy.calledOnce).toBe(true);
});
```

[Read more](https://martinfowler.com/articles/mocksArentStubs.html) on Mocks vs Stubs vs Spies.

### Mock Data

More often than not, bugs are revealed under some very specific and surprising input . The more realistic the test input is, the greater the chances are to catch bugs early. Use Center's own package for fake data, `@core/fake-data`, which provides methods and utilities for generating and working with pseudo-real data and Center-specific data structures. The package uses [Faker](https://github.com/faker-js/faker) under the hood to generate pseudo-real data that resembles production data. For example, such libraries can generate realistic phone numbers, usernames, credit cards numbers, company names, and even ‘lorem ipsum’ text. You may also create some tests (on top of unit tests, not as a replacement) that randomize the data to stretch your unit under test or even import real data from your production environment.

## Don’t catch errors, expect them

When writing a test that asserts that some input triggers an error, it might look right to use try-catch-finally and asserts that the catch clause was entered. The result is an awkward and verbose test case (example below) that hides the simple test intent and the result expectations.

A more elegant alternative is using a one-line dedicated assertion: `expect(method).toThrow()`. Also, ensure the exception contains a property that tells the error type, otherwise we won't be able to differentiate from a generic error from the expected one.

```ts title="❌ Bad"
it("should throw a 400 error when there is no product name", async () => {
  let errorWeExceptFor = null;

  try {
    const result = await addNewProduct({});
  } catch (error) {
    expect(error.code).toBe("Invalid input.");
    errorWeExceptFor = error;
  }
  expect(errorWeExceptFor).not.toBeNull();
  //if this assertion fails, the tests results/reports will only show
  //that some value is null, there won't be a word about a missing Exception
});
```

```ts title="✅ Good"
it("should throw a 400 error when there is no product name", async () => {
  await expect(() => addNewProduct({})).toThrowError("Invalid input.");
});
```
