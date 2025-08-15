import { afterAll, describe, expect } from "vitest";

import { CardBehavior, type ICard } from "@core/cards-sdk";
import { Expect } from "@core/test-utils";

import { CardResponseValidator } from "../Validators";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

describe("Card Bulk Actions Tests", () => {
  beforeEach((context) => setup(context, { withMongo: false }));
  afterAll(teardown);

  it("bulk card request should return formatted request with card info", async ({
    callAPI,
    ctx,
  }) => {
    const response = await callAPI<{ result: ICard[] }>({
      httpMethod: "POST",
      url: "/v3.0/bulk",
      queryParams: {
        orgid: ctx.user.orgID,
      },
      body: [
        {
          ID: "1",
          cards: [],
          orgID: ctx.user.orgID,
          emailAddress: "emailAddress",
          emailVerified: false,
          firstName: "firstName",
          lastName: "lastName",
          loginID: "loginID",
          roles: [],
          billingAddress: {
            address: "test address 1",
            address2: "test address 2",
            city: "test city",
            state: "LA",
            postalCode: "11111",
            country: "US",
          },
          cardLimit: 100,
        },
        {
          ID: "2",
          cards: [],
          orgID: ctx.user.orgID,
          emailAddress: "emailAddress2@domain",
          emailVerified: false,
          firstName: "firstNameONE",
          lastName: "lastNameONE",
          loginID: "loginIDONE",
          roles: [],
          billingAddress: {
            address: "test address 1",
            address2: "test address 2",
            city: "test city",
            state: "LA",
            postalCode: "11111",
            country: "US",
          },
          cardLimit: 200,
        },
      ],
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body?.result).to.be.an("array");
    const newCard = response.body?.result[0];
    Expect.exists(newCard);

    const validator = new CardResponseValidator();
    await validator.validate(newCard);

    // We don't support non-standard behavior for bulk actions, but it should set the value.
    expect(newCard.cardBehavior, "should have default behavior").equals(CardBehavior.customCycle);
  });

  it("bulk card request should return usersCardObject", async ({ callAPI, ctx }) => {
    const response = await callAPI<{ usersCardObject: Record<string, unknown> }>({
      httpMethod: "POST",
      url: "/v3.0/bulk",
      queryParams: {
        orgid: ctx.user.orgID,
        includecardsobj: true,
      },
      body: [
        {
          ID: "1",
          cards: [],
          orgID: ctx.user.orgID,
          emailAddress: "emailAddress",
          emailVerified: false,
          firstName: "firstName",
          lastName: "lastName",
          loginID: "loginID",
          roles: [],
          billingAddress: {
            address: "test address 1",
            address2: "test address 2",
            city: "test city",
            state: "LA",
            postalCode: "11111",
            country: "US",
          },
          cardLimit: 100,
        },
      ],
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    Expect.exists(response.body?.usersCardObject);
    expect(response.body.usersCardObject).to.be.an("object");
  });

  it("bulk card request shouldn't order card if invalid data", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/bulk",
      body: [
        {
          ID: "test-id-1",
          cards: [],
          orgID: "orgID",
          emailAddress: "emailAddress",
          emailVerified: false,
          firstName: "firstName",
          lastName: "lastName",
          loginID: "loginID",
          roles: [],
          billingAddress: {
            address: "",
            address2: "test address 2",
            city: "test city",
            state: "LA",
            postalCode: "11111",
            country: "US",
          },
          cardLimit: 100,
        },
      ],
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body).to.be.an("object");
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Invalid address values for users with IDs: test-id-1",
    );
  });
});
