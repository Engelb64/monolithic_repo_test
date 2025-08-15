import { afterAll, describe, expect } from "vitest";

import { CardBehavior, CardFormat } from "@core/cards-sdk";

import type { InReviewCardRequest } from "../CardRequests/types";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { createTestCardApprovalRequest } from "./utils";

describe("Card Approval Requests CRUD Tests", () => {
  beforeEach((context) => setup(context, { withMongo: true }));
  afterAll(teardown);

  it("should return statusCode 200", async ({ callAPI }) => {
    const result = await callAPI<{ ID: string }>({
      httpMethod: "POST",
      url: "/v3.0/requests",
      queryParams: {
        orgID: "641073bab1d1729bf90fbbc5",
      },
      body: {
        requestor: "12345",
        cardInfo: {
          billingCity: "San Francisco",
          billingState: "CA",
          billingCountry: "US",
          billingZipOrPostalCode: "94105",
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          userID: "12345",
          shippingMethod: "standard",
          limit: 1000,
          address: {
            address: "123 Main St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94105",
            country: "US",
          },
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(200);
    expect(result.body?.ID).to.exist;
  });

  it("should get parameter orgID from ctx and return statusCode 200", async ({ callAPI }) => {
    const result = await callAPI<{ ID: string }>({
      httpMethod: "POST",
      url: "/v3.0/requests",
      body: {
        requestor: "12345",
        cardInfo: {
          billingCity: "San Francisco",
          billingState: "CA",
          billingCountry: "US",
          billingZipOrPostalCode: "94105",
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          userID: "12345",
          shippingMethod: "standard",
          limit: 1000,
          address: {
            address: "123 Main St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94105",
            country: "US",
          },
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(200);
    expect(result.body?.ID).to.exist;
  });

  it("should return error without required parameter requestor", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/requests",
      queryParams: {
        orgID: "641073bab1d1729bf90fbbc5",
      },
      body: {
        cardInfo: {
          billingCity: "San Francisco",
          billingState: "CA",
          billingCountry: "US",
          billingZipOrPostalCode: "94105",
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          userID: "12345",
          shippingMethod: "standard",
          limit: 1000,
          address: {
            address: "123 Main St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94105",
            country: "US",
          },
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      'Invalid request. instance requires property "requestor"',
    );
  });

  it("should return error without required parameter cardInfo", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/requests",
      queryParams: {
        orgID: "641073bab1d1729bf90fbbc5",
      },
      body: {
        requestor: "12345",
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      'Invalid request. instance requires property "cardInfo"',
    );
  });

  it("should update card request data", async ({ callAPI }) => {
    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI<InReviewCardRequest>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}",
      pathParams: { cardRequestID },
      body: {
        requestor: "12345",
        purpose: "test",
        cardInfo: {
          billingCity: "San Francisco",
          billingState: "CA",
          billingCountry: "US",
          billingZipOrPostalCode: "94105",
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          userID: "12345",
          shippingMethod: "standard",
          cardFormat: CardFormat.virtual,
          limit: 3000,
          address: {
            address: "123 Main St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94105",
            country: "US",
          },
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(200);
    const updatedCardRequest = result.body;

    expect(updatedCardRequest?.purpose).to.equal("test");
    expect(updatedCardRequest?.limit).to.equal(3000);
    expect(updatedCardRequest?.cardFormat).to.equal(CardFormat.virtual);
    expect(updatedCardRequest?.cardBehavior).to.equal(CardBehavior.standard);
  });

  it("should return error without required parameter cardRequestID", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}",
      body: {
        requestor: "12345",
        purpose: "test",
        cardInfo: {
          cardFormat: CardFormat.physical,
          limit: 3000,
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      "Invalid request. Card request ID must be provided.",
    );
  });

  it("should return error when card request is not found", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/requests/{cardRequestID}",
      pathParams: { cardRequestID: "12345" },
      body: {
        requestor: "12345",
        purpose: "test",
        cardInfo: {
          billingCity: "San Francisco",
          billingState: "CA",
          billingCountry: "US",
          billingZipOrPostalCode: "94105",
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          userID: "12345",
          shippingMethod: "standard",
          limit: 3000,
          address: {
            address: "123 Main St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94105",
            country: "US",
          },
        },
      },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(404);
    expect(result.body?.errorMessage).to.equal("Not found. Card request not found");
  });

  it("should return 204 after deleting card request", async ({ callAPI }) => {
    const cardRequestID = await createTestCardApprovalRequest(callAPI);
    const result = await callAPI({
      httpMethod: "DELETE",
      url: "/v3.0/requests/{cardRequestID}",
      pathParams: { cardRequestID },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(204);
  });

  it("should return error without required parameter requestId", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "DELETE",
      url: "/v3.0/requests/{cardRequestID}",
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(400);
    expect(result.body?.errorMessage).to.equal(
      "Invalid request. Card request ID must be provided.",
    );
  });

  it("should return error when card request is not found", async ({ callAPI }) => {
    const result = await callAPI<{ errorMessage: string }>({
      httpMethod: "DELETE",
      url: "/v3.0/requests/{cardRequestID}",
      pathParams: { cardRequestID: "12345" },
    });

    expect(result).to.exist;
    expect(result.statusCode).to.equal(404);
    expect(result.body?.errorMessage).to.equal("Not found. Card request not found");
  });
});
