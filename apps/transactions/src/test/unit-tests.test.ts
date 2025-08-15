import { describe, expect, it } from "vitest";

import { CardStatus } from "@core/cards-sdk";
import { ApiResponse, type IApiResponse } from "@core/service";
import { Mocks } from "@core/test-utils";

import { API } from "../api";

class MockServiceRequest extends Mocks.ServiceRequest {
  send(done: any) {
    if (this.httpMethod === "GET" && this.resourcePath == "/v3.0/{cardReferenceID}/private") {
      const card = {
        ID: "card1",
        orgID: "org1",
        type: "credit",
        last4: "1234",
        limit: 1,
        cardProgramInstanceID: "P-820:CKGWD",
        timeStamp: new Date().toISOString(),
        cardholderID: "user1",
        statusCode: CardStatus.Open,
        cardReferenceID: "card-token-1",
        comdataID: {
          accountCode: "P-820",
          customerID: "CKGWD",
        },
      };
      return done(null, card);
    } else {
      return done(ApiResponse.notFound(), null);
    }
  }
}

const ctx = Mocks.getMockContext({
  service: "transactions-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SQS: Mocks.SQS,
    LambdaServiceRequest: MockServiceRequest,
  },
});

const invokePostCardStatus = async (api, body: any): Promise<IApiResponse> => {
  const request = new Mocks.UnitTestRequest(api, "POST", "/v3.0/card/status", ctx);
  request.body = body;

  try {
    return (await request.send()) as IApiResponse;
  } catch (err) {
    expect(err).to.not.exist;
    throw err;
  }
};

describe("api calls", () => {
  it("should return reasonably quickly", async () => {
    const api = new API(ctx.params);

    const cardStatusBody = {
      event: "card-status-events",
      id: "ed646811-c4c3-4b55-807c-c4877eae82bb",
      creationTime: "2020-07-30 15:16:28.254000",
      customer: {
        id: "P-820",
        name: "CENTER",
        accountNumber: "CKGWD",
        accountName: "CreditOne(dev)",
      },
      metadata: {
        change: "card-status",
        changeType: "DISABLE",
        changeTime: "2020-07-30 15:16:14.267051",
      },
      elements: [
        {
          type: "STATUS made up",
          status: "open",
          expirationDate: "2312",
          card: {
            employeeNumber: "326V77N7L6",
            token: "326V77N7L6",
            cardHolderFirstName: "MORPHEUS",
            cardHolderLastName: "NERO",
          },
        },
      ],
    };

    const response = await invokePostCardStatus(api, cardStatusBody);
    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });
});
