import _ from "lodash";
import { describe, expect, it } from "vitest";

import { getCtx, loadConfig, type IContext } from "@core/common";

import { CreditAPIBase, type IBusinessException } from "../classes/CreditAPIBase";
import type { IComdataSoapClient } from "../interfaces/IComdataSoapClient";

// Comdata API Config
const comdataConfig = {
  wsdlUrl:
    "https://api.iconnectdata.com/FleetCreditWS/services/FleetCreditWS0200/wsdl/FleetCreditWS0200.wsdl",
  transactionTopicARN: "transactionTopicARN",
  pollingInterval: 60000,
  restPort: 8080,
  maxRows: 5000,
  comdataCredentials: {
    userId: "userId",
    password: "password",
  },
  masterCardUrl: "https://w6.iconnectdata.com/MCWS/MCWS.wsdl",
  masterCardCredentials: {
    userId: "userId",
    password: "password",
  },
};

// Faking S3 to load Compdata API Config
class FakeS3 {
  region = null;

  constructor(region) {
    this.region = region;
  }

  getObject = (_params) => ({
    promise: () =>
      new Promise((resolve) => {
        return resolve({ Body: JSON.stringify(comdataConfig) });
      }),
  });
}

// Sample API to check CreditAPIBase
class SampleAPI extends CreditAPIBase {
  public retries = 3;

  constructor(ctx: IContext) {
    super(ctx, "comdata");
    this.ctx.queryConfig = <T = unknown>(): Promise<T> => {
      return Promise.resolve(comdataConfig as T);
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public onRequest = () => {};

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public onResponse = () => {};

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public onSoapError = () => {};

  public makeSOAPRequest(
    client: IComdataSoapClient,
    methodName: string,
    params: any,
  ): Promise<any> {
    return super.forwardSOAPRequest(client, methodName, params);
  }

  // Get current client of api
  public async getClient() {
    return await this.createClient<IComdataSoapClient>();
  }

  // Parsing error from soap response
  protected getError(err: any): IBusinessException {
    if (err) {
      const response = _.get(err, "response");
      if (response) {
        const body = _.get(err, "root.Envelope.Body");
        if (body) {
          const fault = _.get(body, "Fault");
          if (fault) {
            const exception: IBusinessException = _.get(fault, "detail.BusinessException");
            if (exception) {
              return exception;
            } else {
              const error: IBusinessException = {
                statusCode: CreditAPIBase.GetHttpStatusCode({
                  messageCode: fault.faultcode,
                  message: "",
                }),
                messageCode: fault.faultcode,
                message: `Fault: ${fault.faultstring}`,
              };

              return error;
            }
          }
        }
      }
      return err;
    }

    // @ts-expect-error this should match the interface
    return null;
  }
}

// Setting FakeS3 to context S3
const mockCtx = getCtx(undefined, undefined, loadConfig(process.env.TSID_ENVIRONMENT));
mockCtx.params = {
  // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
  S3: FakeS3,
};

// skipped due to be blocking CI/CD
describe("CreditAPIBase", { skip: true }, () => {
  it("Should resend request in case of 5XX status", async () => {
    // API to test
    const api = new SampleAPI(mockCtx);

    // Soap client
    const client = await api.getClient();

    // API method to test
    const methodToTest = "inquireCardV02";

    // Sample successful response
    const data = "success";

    // Sample error response
    const error = {
      // This message code will lead to 500 status code
      messageCode: "000000",
      message: "Oops. Something went wrong.",
    };

    // Retries count of comdata api
    let { retries } = api;

    // Simulate client method to manage response
    client[methodToTest] = (params, cb) => {
      // If its the last retry, send successful response
      if (retries === 0) {
        return cb(null, data as any, "", {});
      }
      // Otherwise send error to send request again
      else {
        retries--;
        // @ts-expect-error this doesn't match callback types
        cb(error, null, null, null);
      }
    };

    const response = await api.makeSOAPRequest(client, methodToTest, {});
    expect(response).to.equal(data);
  });

  it("Should not call SOAP method for test accounts", async () => {
    // API to test
    const api = new SampleAPI(mockCtx);

    // Soap client
    const client = await api.getClient();

    // API method to test
    const methodToTest = "inquireCardV02";

    // Sample error response
    const error = {
      // This message code will lead to 500 status code
      messageCode: "000000",
      message: "Oops. Something went wrong.",
    };

    // Simulate client method to manage response
    client[methodToTest] = (params, cb) => {
      // @ts-expect-error this doesn't match callback types
      cb(error, null, null, null);
    };

    const response = await api.makeSOAPRequest(client, methodToTest, {
      customerId: "TEST-CUST",
    });

    expect(response.responseCode).to.equal("00");
    expect(response.responseDescription).to.equal("OK");
  });

  it("Should listen for request, response and error", async () => {
    // API to test
    const api = new SampleAPI(mockCtx);
    api.retries = 0;

    // Soap client
    const client = await api.getClient();
    // Checking request log
    let isListeningRequest = false;
    api.onRequest = () => (isListeningRequest = true);

    // Checking response log
    let isListeningResponse = false;
    api.onResponse = () => (isListeningResponse = true);

    // Checking error log
    let isListeningError = false;
    api.onSoapError = () => (isListeningError = true);

    // API method to test
    const methodToTest = "cardListingV02";

    try {
      // Send soap request
      await api.makeSOAPRequest(client, methodToTest, {});
    } catch {
      // Error is ok here
    }

    expect(isListeningRequest).to.equal(true);
    expect(isListeningResponse).to.equal(true);
    expect(isListeningError).to.equal(true);
  });
});
