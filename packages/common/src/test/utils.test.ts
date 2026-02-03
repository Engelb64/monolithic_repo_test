import { describe, expect, it } from "vitest";

import {
  getEnumByValue,
  isUUID,
  isValidEmail,
  newID,
  normalizeTopicARN,
  parseARN,
} from "../classes/Utils";

describe("Utils", () => {
  describe("normalizeTopicARN", () => {
    it.for([
      ["example-topic.fifo"],
      ["example-topic_stage.fifo"],
      ["example-topic_dev"],
      ["example-topic_stage"],
      ["example-topic_prod"],
      ["example-topic_production"],
      ["example-topic"],
    ])("should parse %s", ([topic]) => {
      const parsedTopic = normalizeTopicARN(`arn:aws:sns:us-west-2:ACCOUNT_ID:${topic}`);
      expect(parsedTopic).toBe("example-topic");
    });
    it.for([["example-topic_fakeEnv"]])("should parse %s", ([topic]) => {
      const parsedTopic = normalizeTopicARN(`arn:aws:sns:us-west-2:ACCOUNT_ID:${topic}`);
      expect(parsedTopic).toBe(topic);
    });
  });
  describe("parseARN", () => {
    it("should parse null ARN", () => {
      const parsed = parseARN(null);
      expect(parsed).to.deep.equal({
        accountID: "",
        alias: "$LATEST",
        region: "",
        resourceID: "",
        resourceType: "",
        service: "",
      });
    });
    it("should parse invalid ARN", () => {
      const parsed = parseARN("this is an invalid ARN");
      expect(parsed).to.deep.equal({
        accountID: "",
        alias: "$LATEST",
        region: "",
        resourceID: "",
        resourceType: "",
        service: "",
      });
    });
    it("should parse arn:aws:service:region:account-id:resource-id", () => {
      const parsed = parseARN("arn:aws:service:region:account-id:resource-id");
      expect(parsed).to.deep.equal({
        accountID: "account-id",
        alias: "$LATEST",
        region: "region",
        resourceID: "resource-id",
        resourceType: "", // no resourceType in this ARN format
        service: "service",
      });
    });
    it("should parse arn:aws:service:region:account-id:resource-type/resource-id", () => {
      const parsed = parseARN("arn:aws:service:region:account-id:resource-type/resource-id");
      expect(parsed).to.deep.equal({
        accountID: "account-id",
        alias: "$LATEST",
        region: "region",
        resourceID: "resource-id",
        resourceType: "resource-type",
        service: "service",
      });
    });
    it("should parse arn:aws:service:region:account-id:resource-type/resource-id:alias", () => {
      const parsed = parseARN("arn:aws:service:region:account-id:resource-type/resource-id:alias");
      expect(parsed).to.deep.equal({
        accountID: "account-id",
        alias: "alias",
        region: "region",
        resourceID: "resource-id",
        resourceType: "resource-type",
        service: "service",
      });
    });
    it("should parse arn:aws:service:region:account-id:resource-type:resource-id", () => {
      const parsed = parseARN("arn:aws:service:region:account-id:resource-type:resource-id");
      expect(parsed).to.deep.equal({
        accountID: "account-id",
        alias: "$LATEST",
        region: "region",
        resourceID: "resource-id",
        resourceType: "resource-type",
        service: "service",
      });
    });
    it("should parse arn:aws:service:region:account-id:resource-type:resource-id:alias", () => {
      const parsed = parseARN("arn:aws:service:region:account-id:resource-type:resource-id:alias");
      expect(parsed).to.deep.equal({
        accountID: "account-id",
        alias: "alias",
        region: "region",
        resourceID: "resource-id",
        resourceType: "resource-type",
        service: "service",
      });
    });
    it("should parse arn:aws:dynamodb:region:account-id:table/Table_name/stream/2024-04-16T00:00:00.001", () => {
      const parsed = parseARN(
        "arn:aws:dynamodb:region:account-id:table/Table_name/stream/2024-04-16T00:00:00.001",
      );
      expect(parsed).to.deep.equal({
        region: "region",
        service: "dynamodb",
        accountID: "account-id",
        resourceType: "table-stream",
        resourceID: "Table_name/stream/2024-04-16T00:00:00.001",
        alias: "$LATEST",
      });
    });
    it("should parse arn:aws:execute-api:region:account-id:api-id/api-stage/METHOD_HTTP_VERB/Resource-path", () => {
      // This is the format passed to the API Gateway authorizer:
      // https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-control-access-using-iam-policies-to-invoke-api.html
      const parsed = parseARN(
        "arn:aws:execute-api:region:account-id:api-id/api-stage/METHOD_HTTP_VERB/Resource-path/with/slashes",
      );
      expect(parsed).to.deep.equal({
        region: "region",
        service: "execute-api",
        accountID: "account-id",
        resourceType: "",
        // You MUST update @core/service Authorizer.ts if the resourceID format ever changes!
        resourceID: "api-id/api-stage/METHOD_HTTP_VERB/Resource-path/with/slashes",
        alias: "$LATEST",
      });
    });
  });

  describe("isUUID", () => {
    it("should match valid UUID", () => {
      expect(isUUID(newID()), "should match valid UUID").to.be.true;
    });
    it("should not match invalid UUID", () => {
      expect(isUUID("this is not a uuid"), "should not match invalid UUID").to.be.false;
    });
  });

  describe("getEnumByValue", () => {
    // String enums transpile differently so need their own test cases
    it("should parse string enum", () => {
      enum StringEnum {
        Bee = "B",
        See = "C",
      }
      expect(getEnumByValue(StringEnum, "C")).to.equal(StringEnum.See);
      expect(getEnumByValue(StringEnum, "ValueDoesNotExist")).to.null;
    });
    it("should parse regular enum", () => {
      enum RegularEnum {
        B,
        See = "C",
      }
      expect(getEnumByValue(RegularEnum, 0)).to.equal(RegularEnum.B);
      expect(getEnumByValue(RegularEnum, "C")).to.equal(RegularEnum.See);
      expect(getEnumByValue(RegularEnum, "ValueDoesNotExist")).to.null;
    });
    it("should get enum by key, as usual", () => {
      enum RegularEnum {
        Bee = "B",
        See = "C",
      }
      expect(RegularEnum["Bee"]).to.equal(RegularEnum.Bee);
      expect(RegularEnum["See"]).to.equal(RegularEnum.See);
    });
  });

  describe("isValidEmail", () => {
    it("should succeed with simple address", () => {
      expect(isValidEmail("user@example.com")).to.be.true;
    });
    it("should succeed with plus address", () => {
      expect(isValidEmail("user+name@example.com")).to.be.true;
    });
    it("should succeed with apostrophe in local-part (FS-228)", () => {
      expect(isValidEmail("georgia.o'keeffe@example.com")).to.be.true;
    });
    it("should fail with quoted local-part", () => {
      // This rare form is technically valid but not supported by our validator
      expect(isValidEmail('"user"@example.com')).to.be.false;
      expect(isValidEmail('"user@domain"@example.com')).to.be.false;
    });
    it("should fail with multiple @", () => {
      expect(isValidEmail("user@otheruser@example.com")).to.be.false;
    });
    it("should fail with 1-character tld (invalid)", () => {
      expect(isValidEmail("user@example.x")).to.be.false;
    });
    it("should fail with leading .", () => {
      expect(isValidEmail(".user@example.com")).to.be.false;
      expect(isValidEmail("user@.example.com")).to.be.false;
    });
    it("should fail with trailing .", () => {
      expect(isValidEmail("user.@example.com")).to.be.false;
      expect(isValidEmail("user@example.com.")).to.be.false;
    });
  });
});
