import { promisify } from "util";
import _ from "lodash";

import { Mocks } from "@core/test-utils";

import syncableFieldsCenter from "../syncable-fields-center.json";

export enum LambdaServices {
  Expenses = "expenses-v3-0-",
  Forms = "forms-v3-0-",
  GeneralLedger = "generalledger-v3-0-",
  Users = "users-v3-0-",
}
export class MockServiceRequest extends Mocks.ServiceRequest {
  send(done?: any) {
    if (!done) return promisify(this.send.bind(this))();

    const data = this.dynamicResponses();

    if (data) {
      // @ts-expect-error TS2356
      data.calls++;
      return done(null, data.response);
    }

    this.hardcodedResponses(done);
  }

  dynamicResponses() {
    const service = MockServiceRequest.trimEnv(this.lambdaFunctionName);
    return _.get(
      MockServiceRequest,
      `registeredAPIs["${service}"]["${this.resourcePath}"]["${this.httpMethod}"]`,
      null,
    );
  }

  hardcodedResponses(done: any): void {
    switch (this.resourcePath) {
      case "/v3.0": {
        return done(null, []);
      }

      case "/v3.0/{organizationID}":
      case "/v3.0/{organizationID}/private":
        return done(null, { ID: "MOCK_ORG", name: "Mock Name" });
      case "/v3.0/fields": {
        const filter = `connectorDimension[eq]:vendors;connectorTypeCode[eq]:netsuite`;
        if (filter === this.queryParams?.filter) {
          return done(null, [syncableFieldsCenter.vendors]);
        }
        return done(null, []);
      }
      default: {
        console.log(`Mock API not implemented for ${this.httpMethod} ${this.resourcePath}.`);
        MockServiceRequest.missingCount++;
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }

  static registeredAPIs: Record<
    string,
    Record<
      string,
      Record<
        string,
        {
          calls: number;
          response: any;
        }
      >
    >
  > = {};

  static missingCount = 0;

  static register(service: LambdaServices, method: string, url: string, response: any) {
    const data = { response, calls: 0 };
    _.set(MockServiceRequest, `registeredAPIs["${service}"]["${url}"]["${method}"]`, data);

    return data;
  }

  static clear() {
    MockServiceRequest.registeredAPIs = {};
    MockServiceRequest.missingCount = 0;
  }

  private static trimEnv(lambdaName: string) {
    for (let i = lambdaName.length; i >= 0; i--) {
      if (lambdaName[i] === "-") {
        return lambdaName.slice(0, i + 1);
      }
    }

    return "";
  }
}
