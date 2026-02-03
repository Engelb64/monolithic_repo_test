import { describe, expect, it } from "vitest";

import { allConditions } from "../operators";
import { ConditionOperator, type ICondition } from "../types";

describe("Operators", () => {
  it("startsWith condition evaluates", () => {
    const operator = allConditions[ConditionOperator.SW]!;
    const condition: ICondition = {
      operator: ConditionOperator.SW,
      property: "testProp",
      value: "test",
      isExclusion: false,
    };
    expect(operator.evaluate({ testProp: "test is a this" }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: "this is a test" }, condition)).to.be.false;
  });

  it("regex condition evaluates", () => {
    const operator = allConditions[ConditionOperator.RX]!;
    const condition: ICondition = {
      operator: ConditionOperator.RX,
      property: "testProp",
      value: "^t\\wST", // this operator enforces case insensitive matches
      isExclusion: false,
    };
    expect(operator.evaluate({ testProp: "tEst" }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: "t.st" }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: "this is a test" }, condition)).to.be.false;
  });

  it("include condition evaluates", () => {
    const operator = allConditions[ConditionOperator.INCLUDES]!;
    const condition: ICondition = {
      operator: ConditionOperator.INCLUDES,
      property: "testProp",
      value: "value_1",
    };
    expect(operator.evaluate({ testProp: ["value_1", "value_2"] }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: ["value_2", "value_3"] }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: "value_1" }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: undefined }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: 10 }, condition)).to.be.false;
  });

  it("containsEntry condition evaluates", () => {
    const operator = allConditions[ConditionOperator.CONTAINSENTRY]!;
    const condition: ICondition = {
      operator: ConditionOperator.CONTAINSENTRY,
      property: "testProp",
      value: { sourceName: "123" },
    };
    expect(
      operator.evaluate(
        { testProp: [{ sourceName: "value_1" }, { sourceName: "123" }] },
        condition,
      ),
    ).to.be.true;
    expect(operator.evaluate({ testProp: [{ sourceName: "value_1" }] }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: [{ sourceName: "123" }] }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: undefined }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: "123" }, condition)).to.be.false;
  });
  it("notContainsEntry condition evaluates", () => {
    const operator = allConditions[ConditionOperator.NOTCONTAINSENTRY]!;
    const condition: ICondition = {
      operator: ConditionOperator.NOTCONTAINSENTRY,
      property: "testProp",
      value: { sourceName: "123" },
    };
    expect(
      operator.evaluate(
        { testProp: [{ sourceName: "value_1" }, { sourceName: "123" }] },
        condition,
      ),
    ).to.be.false;
    expect(operator.evaluate({ testProp: [{ sourceName: "value_1" }] }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: [{ sourceName: "123" }] }, condition)).to.be.false;
    expect(operator.evaluate({ testProp: undefined }, condition)).to.be.true;
    expect(operator.evaluate({ testProp: "123" }, condition)).to.be.true;
  });
  it("inObjectOfList condition evaluates", () => {
    const operator = allConditions[ConditionOperator.INOBJSOFLIST]!;
    const condition: ICondition = {
      operator: ConditionOperator.INOBJSOFLIST,
      property: "testProp",
      value: "xkey",
    };
    expect(
      operator.evaluate(
        {
          testProp: [
            { y: "value_1", ykey: 0 },
            { z: "123", zkey: 0 },
            { x: "123", xkey: 0 },
          ],
        },
        condition,
      ),
    ).to.be.false;
    expect(
      operator.evaluate(
        {
          testProp: [
            { y: "value_1", ykey: 0 },
            { z: "123", zkey: 0 },
            { x: "123", okey: 0 },
          ],
        },
        condition,
      ),
    ).to.be.false;
    expect(
      operator.evaluate(
        {
          testProp: [
            { y: "value_1", xkey: 0 },
            { z: "123", xkey: 0 },
            { x: "123", xkey: 0 },
          ],
        },
        condition,
      ),
    ).to.be.true;

    // test for invalid input
    condition.value = {};
    console.log(
      operator.evaluate(
        {
          testProp: [{}],
        },
        condition,
      ),
    );
    expect(
      operator.evaluate(
        {
          testProp: [{}],
        },
        condition,
      ),
    ).to.be.true;
    const condition2: ICondition = {
      operator: ConditionOperator.INOBJSOFLIST,
      property: "testProp",
      value: "xkey",
    };
    expect(
      operator.evaluate(
        {
          testProp: [0],
        },
        condition2,
      ),
    ).to.be.true;
  });
  it("notInObjectOfList condition evaluates", () => {
    const operator = allConditions[ConditionOperator.NINOBJSOFLIST]!;
    const condition: ICondition = {
      operator: ConditionOperator.NINOBJSOFLIST,
      property: "testProp",
      value: "xkey",
    };
    expect(
      operator.evaluate(
        {
          testProp: [
            { y: "value_1", ykey: 0 },
            { z: "123", zkey: 0 },
            { x: "123", xkey: 0 },
          ],
        },
        condition,
      ),
    ).to.be.false;
    expect(
      operator.evaluate(
        {
          testProp: [
            { y: "value_1", ykey: 0 },
            { z: "123", zkey: 0 },
            { x: "123", okey: 0 },
          ],
        },
        condition,
      ),
    ).to.be.true;

    // test for invalid input
    condition.value = {};
    expect(
      operator.evaluate(
        {
          testProp: [{}],
        },
        condition,
      ),
    ).to.be.true;
    const condition2: ICondition = {
      operator: ConditionOperator.NINOBJSOFLIST,
      property: "testProp",
      value: "xkey",
    };
    expect(
      operator.evaluate(
        {
          testProp: [0],
        },
        condition2,
      ),
    ).to.be.true;
  });
});
