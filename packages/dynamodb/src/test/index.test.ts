import type { DynamoDB } from "aws-sdk";
import { beforeEach, describe, expect, it, vitest } from "vitest";

import { AWSUtils } from "@core/common";

import { DynamoDBClient, IN_OPERATOR_MAX_VALUES } from "../DynamoDBClient";

describe("package: dynamodb", () => {
  describe("buildExpression", () => {
    beforeEach(() => {
      // These tests do not need to actually connect to dynamodb
      const mockCreateDynamoDB = vitest
        .spyOn(AWSUtils, "createDynamoDB")
        .mockReturnValue(undefined as unknown as DynamoDB.DocumentClient);
      return () => {
        mockCreateDynamoDB.mockReset();
        mockCreateDynamoDB.mockRestore();
      };
    });

    it("should render not-exists correctly", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };
      const expression = client.buildExpression(params, { A: undefined });

      expect(expression).toEqual("attribute_not_exists(#k0)");
      expect(params.ExpressionAttributeNames).to.deep.equal({ "#k0": "A" });
      expect(params.ExpressionAttributeValues).to.be.undefined;
    });

    it("should render simple equality expression", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };
      const expression = client.buildExpression(params, { A: "a" });

      expect(expression).toEqual("#k0 = :v0");
      expect(params.ExpressionAttributeNames).to.deep.equal({ "#k0": "A" });
      expect(params.ExpressionAttributeValues).to.deep.equal({ ":v0": "a" });
    });

    it("should split up large IN filter", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };
      const expression = client.buildExpression(params, { A: "a" });

      expect(expression).toEqual("#k0 = :v0");
      expect(params.ExpressionAttributeNames).to.deep.equal({ "#k0": "A" });
      expect(params.ExpressionAttributeValues).to.deep.equal({ ":v0": "a" });
    });

    it("should not have redundant parentheses in single $or filter", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };

      // We just need an array with > IN_OPERATOR_MAX_VALUES items.
      const length = 160;
      expect(length).toBeGreaterThan(IN_OPERATOR_MAX_VALUES);
      const largeArray = Array.from({ length }, () => Math.floor(Math.random() * 1000));

      const expression = client.buildExpression(params, { A: { IN: largeArray } });

      const expectedValues = Object.fromEntries(largeArray.map((v, k) => [`:v0_${k}`, v]));
      const expectedValueKeys1 = Array.from({ length: 100 }, (_v, k) => `:v0_${k}`);
      const expectedValueKeys2 = Array.from(
        { length: length - IN_OPERATOR_MAX_VALUES },
        (_v, k) => `:v0_${k + 100}`,
      );

      expect(expression).toEqual(
        `(#k0 IN (${expectedValueKeys1.join(", ")}) OR #k0 IN (${expectedValueKeys2.join(", ")}))`,
      );
      expect(params.ExpressionAttributeNames).to.deep.equal({
        "#k0": "A",
      });
      expect(params.ExpressionAttributeValues).to.deep.equal(expectedValues);
    });

    it("should render a complex query expression", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };
      const expression = client.buildExpression(params, {
        A: { "<>": "a" },
        $or: [{ B: { "=": "b" } }, { $and: [{ C: { ">": "c" } }, { D: { "<": "d" } }] }],
      });

      expect(expression).toEqual(
        "#k0 <> :v0 and (#k1__0 = :v1__0 or (#k1__1__0 > :v1__1__0 and #k1__1__1 < :v1__1__1))",
      );
      expect(params.ExpressionAttributeNames).to.deep.equal({
        "#k0": "A",
        "#k1__0": "B",
        "#k1__1__0": "C",
        "#k1__1__1": "D",
      });
      expect(params.ExpressionAttributeValues).to.deep.equal({
        ":v0": "a",
        ":v1__0": "b",
        ":v1__1__0": "c",
        ":v1__1__1": "d",
      });
    });

    it("Should group nested expressions", () => {
      const client = new DynamoDBClient();
      const params: DynamoDB.DocumentClient.QueryInput = { TableName: "fake table" };

      const expression = client.buildExpression(params, {
        A: { "<>": "a" },
        $and: [
          {
            $or: [
              { cardFormat: "physical" },
              {
                $and: [{ cardBehavior: "singleTransaction" }, { cardFormat: "virtual" }],
              },
            ],
          },
          {
            $or: [
              {
                statusCode: { IN: ["Open", "IssuedInactive"] },
              },
              {
                $and: [{ statusCode: "Inactive" }, { isActive: false }],
              },
            ],
          },
        ],
      });

      expect(expression).toEqual(
        "#k0 <> :v0 and (#k1__0__0 = :v1__0__0 or (#k1__0__1__0 = :v1__0__1__0 and #k1__0__1__1 = :v1__0__1__1)) and (#k1__1__0 IN (:v1__1__0_0, :v1__1__0_1) or (#k1__1__1__0 = :v1__1__1__0 and #k1__1__1__1 = :v1__1__1__1))",
      );

      expect(params.ExpressionAttributeNames).to.deep.equal({
        "#k0": "A",
        "#k1__0__0": "cardFormat",
        "#k1__0__1__0": "cardBehavior",
        "#k1__0__1__1": "cardFormat",
        "#k1__1__0": "statusCode",
        "#k1__1__1__0": "statusCode",
        "#k1__1__1__1": "isActive",
      });
      expect(params.ExpressionAttributeValues).to.deep.equal({
        ":v0": "a",
        ":v1__0__0": "physical",
        ":v1__0__1__0": "singleTransaction",
        ":v1__0__1__1": "virtual",
        ":v1__1__0_0": "Open",
        ":v1__1__0_1": "IssuedInactive",
        ":v1__1__1__0": "Inactive",
        ":v1__1__1__1": false,
      });
    });
  });
});
