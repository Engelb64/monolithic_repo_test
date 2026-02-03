import { beforeEach, it, type TestAPI, type TestFunction, type TestOptions } from "vitest";

import type { LambdaApi } from "@core/service";

import type { BaseAPITestContext, BaseTestContext } from "./Types";

type TestCollectorCallable<C = object> = {
  /**
   * @deprecated Use options as the second argument instead
   */
  <ExtraContext extends C>(
    name: string,
    fn: TestFunction<ExtraContext>,
    options: TestOptions,
  ): void;
  <ExtraContext extends C>(
    name: string,
    fn?: TestFunction<ExtraContext>,
    options?: number | TestOptions,
  ): void;
  <ExtraContext extends C>(
    name: string,
    options?: TestOptions,
    fn?: TestFunction<ExtraContext>,
  ): void;
};

type TestForFunctionReturn<T, C extends BaseTestContext = BaseTestContext> = (
  name: string,
  fn: (arg: T, context: C) => void | PromiseLike<void>,
) => void;

type TestAPIWithCustomContext<C extends BaseTestContext = BaseTestContext> = Omit<TestAPI, "for"> &
  TestCollectorCallable<C> & {
    for<T>(cases: readonly T[]): TestForFunctionReturn<T, C>;
  };

export const customizeIt = <API extends LambdaApi, C extends BaseAPITestContext<API>>(): {
  beforeEach: (fn: (context: C, suite?: unknown) => unknown, timeout?: number) => void;
  it: TestAPIWithCustomContext<C>;
} => {
  const customIt = it as unknown as TestAPIWithCustomContext<C>;
  const vitestFor = customIt.for.bind(customIt);
  customIt.for = <T>(cases: readonly T[]) => vitestFor<T>(cases);
  return {
    it: customIt,
    beforeEach,
  };
};
