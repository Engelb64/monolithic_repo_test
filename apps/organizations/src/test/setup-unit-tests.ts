import type { SNSEvent } from "aws-lambda";

import { type ICardProgramInstance } from "@core/cards-sdk";
import { type IOrganization } from "@core/center-sdk";
import { Time, Utils } from "@core/common";
import { MongoInstance } from "@core/mongo";
import { QueueType } from "@core/sqs";
import { LocalDynamoDBHelper, Mocks, MockSQSClient as MockSQS } from "@core/test-utils";

import { API } from "../api";
import { Mongo } from "../mongo";
import OpenAPI from "../swagger.json";
import cardPrograms from "./card-programs.json";
import MockSecretsManager from "./MockSecretsManager";

export class MockServiceRequest extends Mocks.ServiceRequest {
  static calls: MockServiceRequest[] = [];

  static clearCalls() {
    MockServiceRequest.calls = [];
  }

  static getCall(method: string, path: string) {
    return MockServiceRequest.calls.find(({ resourcePath, httpMethod }) => {
      const matchingPath = resourcePath === path;
      const matchingMethod = httpMethod === method;

      return matchingPath && matchingMethod;
    });
  }

  send() {
    MockServiceRequest.calls.push(this);

    switch (this.resourcePath) {
      case "/v3.0": {
        if (this.lambdaFunctionName.startsWith("cardprograms-v3-0-dev")) {
          return cardPrograms[ctx.env];
        }
        break;
      }

      case "/v3.0/toggles/{toggleID}/{orgID}": {
        return null;
      }

      case "/v3.0/transfers/direct-to-indirect":
      case "/v3.0/funding-sources/{fundingSourceId}":
        return null;

      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

export class MockSQSClient {
  static calls: any[] = [];

  send(data: any) {
    MockSQSClient.calls.push(data);
  }

  static clearCalls() {
    MockSQSClient.calls = [];
  }
}

const dynamoHelper = new LocalDynamoDBHelper("organizations");

export const ctx = Mocks.getMockContext({
  service: "organizations-tests",
  useLogger: true,
  params: {
    Processor: {
      ProcessorProxyClientFactory: Mocks.ProcessorProxyClientFactory,
    },
    LambdaServiceRequest: MockServiceRequest,
    OpenAPI,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    DocumentClientFactory: dynamoHelper.DocumentClientFactory,
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SecretsManager: MockSecretsManager,
    SQSClient: MockSQSClient,
    CardReissuanceClient: new MockSQS({
      type: QueueType.CardProgram,
      name: "card-reissuance-card-program",
    }),
  },
  mockConfigs: {
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
    "new-org/overwritten-toggles": {},
  },
});

export const testOrg = {
  ID: Utils.newID(),
  name: "Test Organization",
  currencyCode: "USD",
  email: "test@email.com",
  timeZone: "America/Los_Angeles",
  createdOn: new Date().toISOString(),
  shippingAddress: {
    address1: "Test address",
    city: "Test city",
    state: "Test state",
    country: "Test country",
    postalCode: "Test postalCode",
  },
  partnerFields: {
    spotnana: {
      name: "Spotnana",
      orgID: "shalala",
      legalEntityID: "ABC",
    },
  },
} as IOrganization;

export const secondTestOrg = {
  ID: Utils.newID(),
  name: "Test Organization 2",
  currencyCode: "USD",
  email: "test2@email.com",
  timeZone: "America/Los_Angeles",
  createdOn: new Date().toISOString(),
  shippingAddress: {
    address1: "Test address",
    city: "Test city",
    state: "Test state",
    country: "Test country",
    postalCode: "Test postalCode",
  },
  partnerFields: {
    spotnana: {
      name: "Spotnana",
      orgID: "shalala",
      legalEntityID: "ABC",
    },
  },
} as IOrganization;

export const testCardProgram = {
  ID: Utils.newID(),
  name: "Test Card Program",
  programID: "Comdata Credit",
  comdataID: {
    customerID: "AS12D",
    accountCode: "A-123",
  },
  bankSetup: {
    error: undefined,
    infoEntered: false,
    name: undefined,
    pennyTransfersVerified: false,
  },
  active: true,
  issueCards: true,
} as ICardProgramInstance;

const api = new API(ctx.params);

export class SNS {
  static messageId = 0;

  static async sendMessage(message: any) {
    SNS.messageId++;
    const event: SNSEvent = {
      Records: [
        {
          EventSource: "aws:sns",
          EventSubscriptionArn: "test",
          EventVersion: "test",
          Sns: {
            Message: JSON.stringify(message),
            MessageAttributes: {},
            MessageId: SNS.messageId.toString(),
            Signature: "test",
            SignatureVersion: "test",
            SigningCertUrl: "test",
            Timestamp: Time.now(),
            Type: "test",
            TopicArn: "test",
            UnsubscribeUrl: "test",
          },
        },
      ],
    };
    return await api.invokeEventBusEvent(event, ctx);
  }
}

export const getAPIRequest = (method, uri) => new Mocks.UnitTestRequest(api, method, uri, ctx);

export const mongoAfter = async () => {
  // Clean up
  await Mongo.deleteAllOrgs(ctx);
  // Close mongodb connection
  await MongoInstance.close();
};
