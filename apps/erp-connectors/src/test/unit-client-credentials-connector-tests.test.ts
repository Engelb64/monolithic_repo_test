import { describe, expect, it } from "vitest";

import type { IContext } from "@core/common";
import { Mocks } from "@core/test-utils";

import { ClientCredentialsConnector } from "../lib/connectors/base/ClientCredentialsConnector";
import { connectorInfo } from "./mocks/intacct-connector-info";

class TestClientCredentialsConnector extends ClientCredentialsConnector {
  isDimensionSyncSupported(): boolean {
    return false;
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async executeChange(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async getAccounts(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async getCostCenters(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async getDimensionValuesFromERP(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async getSourceTypes(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async validateCredentials(): Promise<never> {
    throw new Error("Not implemented, test elsewhere!");
  }

  // make this public for testing
  public getSecretsKey(_ctx) {
    return super.getSecretsKey(_ctx);
  }

  // make this public for testing
  public credentialsAreWellFormed(credentials: Record<string, string>, _ctx: IContext): boolean {
    return super.credentialsAreWellFormed(credentials, _ctx);
  }
}

describe("ClientCredentialsConnector Unit Tests", () => {
  const ctx = Mocks.getMockContext({
    service: "erp-connectors-tests",
    useLogger: true,
    params: { IsUnitTest: true },
  });
  ctx.user.orgID = "MOCK_ORG";

  describe("constructor()", () => {
    it("should throw an assertion error if authForm is missing from connecorInfo", () => {
      const malformedConnectorInfo = { ...connectorInfo };

      delete malformedConnectorInfo.authForm;

      const construct = () => {
        new TestClientCredentialsConnector(malformedConnectorInfo);
      };

      expect(construct).to.toThrowError(
        "'authForm', which is required by ClientCredentialsConnector, was not found in the 'connectorInfo'.",
      );
    });
  });

  describe("getSecretsKey()", () => {
    it("should return a correct key for a given user/environment", () => {
      const connector = new TestClientCredentialsConnector(connectorInfo);
      const expectedKey = "connector.dev.MOCK_ORG.intacct";
      const key = connector.getSecretsKey(ctx);

      expect(key).to.equal(expectedKey);
    });
  });

  describe("getAuthForm()", () => {
    it("should return the auth form stored on connector info", () => {
      const connector = new TestClientCredentialsConnector(connectorInfo);
      const expectedForm = { fields: connectorInfo.authForm };
      const form = connector.getAuthForm();

      expect(form).to.deep.equal(expectedForm);
    });
  });

  describe("credentialsAreWellFormed()", () => {
    const connector = new TestClientCredentialsConnector(connectorInfo);

    it("should reject credentials that are null or undefined", () => {
      // @ts-expect-error TS2345
      const valid = connector.credentialsAreWellFormed(null, ctx);

      expect(valid).to.be.false;
    });

    it("should reject credentials that are missing required properties on the auth form", () => {
      const missingProperties: Record<string, string> = {
        companyID: "Some Company",
        password: "superGoodPassword",
        locationID: "5",
        // missing userID
      };

      const valid = connector.credentialsAreWellFormed(missingProperties, ctx);

      expect(valid).to.be.false;
    });

    it("should reject credentials that are missing required values on the auth form", () => {
      const missingProperties: Record<string, string> = {
        companyID: "Some Company",
        // @ts-expect-error TS2322
        password: null, // null is not your password, Franklin.
        locationID: "5",
        userID: "Franklin.Smart@some-company.com",
      };

      const valid = connector.credentialsAreWellFormed(missingProperties, ctx);

      expect(valid).to.be.false;
    });

    it("should accept credentials with all required properties", () => {
      const onlyRequired: Record<string, string> = {
        companyID: "Some Company",
        password: "superGoodPassword",
        userID: "Franklin.Smart@some-company.com",
        // omitting locationID, an optional property
      };

      const valid = connector.credentialsAreWellFormed(onlyRequired, ctx);

      expect(valid).to.be.true;
    });

    it("should accept credentials with all known properties", () => {
      const allKnownProperties = {
        companyID: "Some Company",
        userID: "Franklin.Smart@some-company.com",
        password: "superGoodPassword",
        locationID: "5",
      };

      const valid = connector.credentialsAreWellFormed(allKnownProperties, ctx);

      expect(valid).to.be.true;
    });
  });
});
