import { describe, expect, it } from "vitest";

import { Validators } from "@core/service";
import { Mocks } from "@core/test-utils";

import { API } from "../api";
import swagger from "../swagger.json";

export class CardProgramsResponseValidator extends Validators.RequestValidator<
  typeof swagger.definitions
> {
  constructor() {
    // share swagger definition with validation to prevent drift
    super(swagger.definitions, "CardProgramList");
  }
}

const ctx = Mocks.getMockContext({
  service: "card-programs-tests",
  useLogger: true,
  params: { IsUnitTest: true },
});
const { UnitTestRequest, ServiceRequest } = Mocks;

const creditCardProgramInstanceID = "AG847|CG2C5";
class MockServiceRequest extends ServiceRequest {
  send(): Promise<unknown> {
    this.ctx.logger.info("Sending mock REST request to " + this.resourcePath + "...");

    switch (this.resourcePath) {
      case "/v3.0/{organizationID}/private": // intentional fall-through
      case "/v3.0/{organizationID}": {
        const org = {
          key: "f252fde2-fefd-413f-b12b-952325e55449",
          fiscalYearStartDate: "2017-01-01T16:00:03-08:00",
          name: "November Rain",
          ID: "f252fde2-fefd-413f-b12b-952325e55449",
          currencyCode: "USD",
          orgID: "f252fde2-fefd-413f-b12b-952325e55449",
          programID: null,
          stakeholderID: null,
          kycAMLComplete: false,
          cardPrograms: [
            {
              name: "Center ID Debit",
              ID: creditCardProgramInstanceID,
              bankSetup: {
                name: null,
                error: null,
                infoEntered: false,
                pennyTransfersVerified: false,
              },
              active: false,
              programID: "Comdata Credit",
              issueCards: false,
              stakeholderID: "nov2d",
              shippingAddress: {
                address: "321 Main Street",
                city: "Fargo",
                state: "TX",
                postalCode: "11111",
                country: "USA",
              },
            },
          ],
        };

        return Promise.resolve(org);
      }
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

describe("Card Programs", function () {
  describe("GET /cardprograms", function () {
    it("should return an array with several card programs", async function () {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      const api = new API({
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        S3: s3,
        LambdaServiceRequest: MockServiceRequest,
      });
      const request = new UnitTestRequest(api, "GET", "/v3.0", ctx);
      const cardPrograms = await request.send();

      expect(cardPrograms).to.exist;

      //Make sure we have programs
      const validator = new CardProgramsResponseValidator();
      await validator.validate(cardPrograms.body);
    });
  });

  describe("GET /cardprograms defaultcardlimit", function () {
    it("should return the default card limit value", async function () {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      const api = new API({
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        S3: s3,
        LambdaServiceRequest: MockServiceRequest,
      });
      const request = new UnitTestRequest(
        api,
        "GET",
        "/v3.0/{cardProgramInstanceID}/defaultcardlimit",
        ctx,
      );
      request.pathParams = {
        cardProgramInstanceID: encodeURIComponent(creditCardProgramInstanceID),
      };
      const data = await request.send();
      expect(data).to.exist;
    });
  });
});
