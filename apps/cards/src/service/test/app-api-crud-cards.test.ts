import { afterAll, describe, expect } from "vitest";

import {
  CadenceCycleWeekdays,
  CardBehavior,
  CardFormat,
  CardProgramType,
  CardStatus,
  ShippingMethod,
  type ICard,
} from "@core/cards-sdk";
import { type IApiResponse, type IPaginatedResponse } from "@core/common";
import { getDBClient, IN_OPERATOR_MAX_VALUES } from "@core/dynamodb";
import { Validators } from "@core/service";
import { Expect } from "@core/test-utils";

import { CARDS_TABLE_NAME } from "../service";
import swagger from "../swagger.json";
import { CardResponseValidator } from "../Validators";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { closedAtRecent, getTestCards, seedTestCards } from "./utils";

describe("Cards CRUD Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    await seedTestCards(context.ctx);

    return runAfter;
  });

  afterAll(teardown);

  it("should return 'Invalid request' when the userID is missing", async ({ callAPI }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        cardProgramInstanceID: "123456",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'userID'.",
    );
  });

  it("should return 'Invalid request' when the programID is missing", async ({ callAPI }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "123456",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'cardProgramInstanceID'.",
    );
  });

  it("should return 'Invalid request' when the userID is invalid", async ({ callAPI }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "INVALID",
        cardProgramInstanceID: "1",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal("Invalid request. User does not exist.");
  });

  it("should return 'Invalid request' when the programID is invalid", async ({ callAPI }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        cardProgramInstanceID: "INVALID",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal("Invalid request. Card program does not exist.");
  });

  it("should return 'Invalid request' if the program isn't active", async ({ callAPI }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        cardProgramInstanceID: "MY_INACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal(
      "Invalid request. A card cannot be requested because the card program is not active.",
    );
  });

  it("should return 'Invalid request' if the program doesn't allow cards to be issued", async ({
    callAPI,
  }) => {
    const results = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        cardProgramInstanceID: "MY_PAUSED_DEBIT_PROGRAM",
      },
    });

    expect(results).to.exist;
    expect(results.statusCode).to.equal(400);
    expect(results.body?.errorMessage).to.equal(
      "Invalid request. A card cannot be requested because cards are not being issued for the card program.",
    );
  });

  it("should return 'Accepted' when the user and program are valid", async ({ callAPI }) => {
    const response = await callAPI<ICard>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const newCard = response.body;
    const validator = new CardResponseValidator();
    await validator.validate(newCard);

    expect(newCard?.cardBehavior, "should have default behavior").equals(CardBehavior.customCycle);
  });

  it("should throw error when billing address contains 'newline' token", async ({ callAPI }) => {
    const billingAddress = {
      billingAddress1: "4004 Hillsboro Pike Ste 238B",
      billingCity: "Nashville",
      billingState: "TN",
      billingCountry: "USA",
      billingZipOrPostalCode: "37215",
    };

    for (const addressKey of Object.keys(billingAddress)) {
      const billingAddressClone = structuredClone(billingAddress);
      billingAddressClone[addressKey] = "\n" + billingAddressClone[addressKey];

      const response = await callAPI<{ errorMessage: string }>({
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          userID: "1",
          limit: 888,
          cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
          ...billingAddressClone,
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        `Invalid request. Address contains invalid character(s). Invalid address values ${billingAddressClone[addressKey]}`,
      );
    }
  });

  it("should fail to issue card if first name contains non-alphabetical character", async ({
    callAPI,
  }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "2",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. firstName contains non-alphabetical character",
    );
  });

  it("should fail to issue card if last name contains non-alphabetical character", async ({
    callAPI,
  }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "3",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. lastName contains non-alphabetical character",
    );
  });

  it("should fail when card format is something other than physical or virtual", async ({
    callAPI,
  }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
        cardFormat: "invalid",
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. cardFormat is not one of enum values: physical,virtual.",
    );
  });

  it("should fail when card behavior is invalid", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
        cardBehavior: "invalid",
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      `Invalid request. cardBehavior is not one of enum values: ${Object.values(CardBehavior)
        .sort()
        .join(",")}.`,
    );
  });

  it("should fail when cardBehavior is incompatible with cardFormat", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
        cardFormat: CardFormat.physical,
        cardBehavior: CardBehavior.singleTransaction,
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      `Invalid request. Card behavior '${CardBehavior.singleTransaction}' is only compatible with cardFormat '${CardFormat.virtual}'`,
    );
  });

  it.for([
    { cardFormat: CardFormat.physical, cardBehavior: CardBehavior.standard },
    { cardFormat: CardFormat.virtual, cardBehavior: CardBehavior.singleTransaction },
  ])(
    "should fail when cardBehavior does not support cadence",
    async ({ cardBehavior, cardFormat }, { callAPI }) => {
      const response = await callAPI<{ errorMessage: string }>({
        httpMethod: "POST",
        url: "/v3.0",
        body: {
          userID: "1",
          limit: 888,
          cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
          cardFormat,
          cardBehavior,
          cadence: CadenceCycleWeekdays.friday,
        },
      });

      expect(response.statusCode).to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        `Invalid request. Cadence can only be provided with card behavior '${CardBehavior.customCycle}'`,
      );
    },
  );

  it("should fail when cardBehavior does not support card templates", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
        cardFormat: CardFormat.physical,
        cardBehavior: CardBehavior.standard,
        templateID: CadenceCycleWeekdays.friday,
      },
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      `Invalid request. Template ID can only be provided with card behavior '${CardBehavior.customCycle}' or '${CardBehavior.singleTransaction}'`,
    );
  });

  it("should return the issued credit card object", async ({ callAPI }) => {
    const response = await callAPI<ICard>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const newCard = response.body;

    const validator = new CardResponseValidator();
    await validator.validate(newCard);

    expect(newCard?.cardBehavior, "should have default behavior").equals(CardBehavior.customCycle);
  });

  it("should have physical card format in response when body does not specify card format", async ({
    callAPI,
  }) => {
    const response = await callAPI<ICard>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    Expect.exists(response.body);
    expect(response.body.cardFormat).to.equal(CardFormat.physical);
    expect(response.body.cardBehavior, "should have default behavior").equals(
      CardBehavior.customCycle,
    );
  });

  it("card request shouldn't order card if address is PO Box and shipping method is priority", async ({
    callAPI,
  }) => {
    const billingAddress = {
      address: "po box 45",
      billingCity: "Nashville",
      billingState: "TN",
      billingCountry: "USA",
      billingZipOrPostalCode: "37215",
    };

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
        shippingMethod: ShippingMethod.Priority,
        address: {
          ...billingAddress,
        },
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Priority shipping is not available for PO Boxes",
    );
  });

  it("should not return error for one card", async ({ callAPI }) => {
    const cardID = "f44026be-7d15-4e8d-affa-ea7f5c06a7a9"; // randomly selected card from test data
    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        cardids: cardID,
      },
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items).toHaveLength(1);
    expect(response.body?.items[0]?.ID).toEqual(cardID);
  });

  it("should not return error for two cards", async ({ callAPI }) => {
    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        cardids: "f44026be-7d15-4e8d-affa-ea7f5c06a7a9,a44026be-7d15-4e8d-affa-ea7f5c06a7a9",
      },
    });
    expect(response.statusCode).to.equal(200);
    expect(response.body?.items).toHaveLength(2);

    const itemIDs = new Set(response.body?.items.map((c) => c.ID));
    expect(itemIDs).to.include("f44026be-7d15-4e8d-affa-ea7f5c06a7a9");
    expect(itemIDs).to.include("a44026be-7d15-4e8d-affa-ea7f5c06a7a9");
  });

  it("should return error on too much card IDs", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        cardids: "someID1,someID2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26",
      },
    });

    expect(response.body?.errorMessage).to.equal("Request URI too long.");
    expect(response.statusCode).to.equal(414);
  });

  it("should return error if both 'cardids' and 'userids' query params are specified", async ({
    callAPI,
  }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        cardids: "someID1,someID2",
        userids: "userID1,userID2",
      },
    });

    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Only one of 'cardids', 'userids', or 'referenceids' should be provided.",
    );
    expect(response.statusCode).to.equal(400);
  });

  it("should return card when the cardID is correct", async ({ callAPI }) => {
    const postResponse = await callAPI<ICard>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    const response = await callAPI<ICard>({
      httpMethod: "GET",
      url: "/v3.0/{cardID}",
      pathParams: {
        cardID: postResponse.body!.ID,
      },
    });

    expect(response.body).to.exist;

    const validator = new CardResponseValidator();
    await validator.validate(response.body);
  });

  it("should return card for userid query param", async ({ callAPI, ctx }) => {
    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        userids: ctx.user.ID,
      },
    });

    expect(response.body).to.exist;
    expect(response.body?.items).to.exist;
    expect(response.body?.pagination).to.exist;

    const validator = new CardResponseValidator();
    await validator.validate(response.body?.items[0]);
  });

  it("should return card for a single referenceids query param", async ({ callAPI }) => {
    const referenceID = "RX2FHUBH2P";

    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        referenceids: referenceID,
      },
    });

    Expect.exists(response.body);
    expect(response.body.items).to.exist;
    expect(response.body.pagination).to.exist;
    expect(response.body.items[0]?.cardReferenceID).to.equal(referenceID);
    const validator = new CardResponseValidator();
    await validator.validate(response.body?.items[0]);
  });

  it("should return card for multiple referenceids query param", async ({ callAPI }) => {
    const referenceID1 = "RX2FHUBH2P";
    const referenceID2 = "R33FHUBH2P";

    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        referenceids: `${referenceID1}, ,${referenceID2}`,
      },
    });

    Expect.exists(response.body);
    expect(response.body.items).to.exist;
    expect(response.body.items.length).to.equal(2);
    expect(response.body.pagination).to.exist;
    const returnedReferenceIDs = response.body.items.map((item) => item.cardReferenceID);
    expect(returnedReferenceIDs).to.include(referenceID1);
    expect(returnedReferenceIDs).to.include(referenceID2);

    const validator = new CardResponseValidator();
    await validator.validate(response.body?.items[0]);
  });

  it("COR-2582: should return card for large number of userids query param", async ({
    callAPI,
    ctx,
  }) => {
    const response = await callAPI<IPaginatedResponse<ICard>>({
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        // We only need one real ID here, but need a large number of other values to exercise the dynamodb IN filter.
        userids: `${ctx.user.ID},${Array.from({ length: IN_OPERATOR_MAX_VALUES + 1 })
          .fill("a") // keep it short to prevent querystring-too-long errors
          .join(",")}`,
      },
    });

    expect(response.body).to.exist;
    expect(response.body?.items).to.exist;
    expect(response.body?.pagination).to.exist;

    const validator = new CardResponseValidator();
    await validator.validate(response.body?.items[0]);
  });

  it("should return card by cardReferenceID", async ({ callAPI }) => {
    const response = await callAPI<ICard>({
      httpMethod: "GET",
      url: "/v3.0/{cardReferenceID}/private",
      pathParams: {
        cardReferenceID: "RX2FHUBH2P",
      },
    });

    expect(response.body).to.exist;

    const validator = new CardResponseValidator();
    await validator.validate(response.body);
  });

  it("should get security info", async ({ callAPI }) => {
    const response = await callAPI<{ securityCode: string }>({
      httpMethod: "GET",
      url: "/v3.0/{cardID}/securityinfo",
      pathParams: {
        cardID: "110511854083-8faf8762-fedc-4589",
      },
    });

    expect(response.body).to.exist;
    expect(response.body?.securityCode).to.exist;
    expect(response.statusCode).to.equal(200);
  });

  it("should fail get security info, another user is card owner", async ({ callAPI }) => {
    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "GET",
      url: "/v3.0/{cardID}/securityinfo",
      pathParams: {
        cardID: "f44026be-7d15-4e8d-affa-ea7f5c06a7a9",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(403);
  });

  it("should return cards including MFA card", async ({ callAPI }) => {
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        includemfa: "true",
        limit: 50,
      },
    };
    const response = await callAPI<IPaginatedResponse<ICard>>(options);
    expect(response).to.exist;
    expect(response.body).to.exist;
    expect(response.body?.items).to.exist;
    expect(response.body?.items.length).to.be.above(0);

    const mfaCardFound = response.body?.items?.some((card) => card.type === CardProgramType.mfa);

    expect(mfaCardFound).to.be.true;

    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardList");
    await validator.validate(response.body);
  });

  it("should return cards excluding MFA card", async ({ callAPI }) => {
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
    };
    const response = await callAPI<IPaginatedResponse<ICard>>(options);
    Expect.paginatedResponse(response);
    expect(response.body.items).to.have.length.above(0);

    expect(response.body.items).not.to.equal(
      expect.arrayContaining([expect.objectContaining({ type: CardProgramType.mfa })]),
    );
    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardList");
    await validator.validate(response.body);
  });

  it("should validate cards schema", async ({ callAPI, ctx }) => {
    const entry = {
      cardholderID: "abc123",
      cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
      cardReferenceID: "123456789",
      ID: "8faf8762-fedc-8888-110511853817",
      last4: "1234",
      orgID: "abc123",
      statusCode: "Open",
      timeStamp: "2017-07-27T19:58:02.137Z",
      type: "debit",
    };

    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: entry,
    });

    const options = {
      httpMethod: "GET",
      url: "/v3.0",
    };

    const error = await callAPI(options).catch((e) => e as IApiResponse);
    Expect.httpInvalidRequest(error, /^Invalid request. Missing required parameter/gu);
  });

  it.for([
    {
      description: "should return cards with Closed status only",
      filter: ({ statusCode }: ICard) => statusCode === CardStatus.Closed,
      status: CardStatus.Closed as string,
    },
    {
      description:
        "should return cards with closed status only (case insensitive search, lower case)",
      filter: ({ statusCode }) => statusCode === CardStatus.Closed,
      status: CardStatus.Closed.toLowerCase(),
    },
    {
      description:
        "should return cards with CLOSED status only (case insensitive search, upper case)",
      filter: ({ statusCode }) => statusCode === CardStatus.Closed,
      status: CardStatus.Closed.toUpperCase(),
    },
    {
      description:
        "should return cards with IssuedInactive status (case insensitive search, lower case)",
      filter: ({ statusCode, isActive }) =>
        statusCode === CardStatus.IssuedInactive ||
        (statusCode === CardStatus.Inactive && isActive === false),
      status: CardStatus.IssuedInactive.toLowerCase(),
    },
    {
      description: "should return cards with Closed and Stolen statuses",
      filter: ({ statusCode }) => [CardStatus.Closed, CardStatus.Stolen].includes(statusCode),
      status: [CardStatus.Closed, CardStatus.Stolen].join(","),
    },
  ])("$description", async ({ filter, status }, { callAPI }) => {
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        status,
      },
    };
    const response = await callAPI<IPaginatedResponse<ICard>>(options);
    Expect.paginatedResponse(response);
    expect(response.body.items).to.have.length.above(0);

    const filteredCards = response.body.items.filter(filter);

    expect(filteredCards).to.have.length(response.body.items.length);
    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardList");
    await validator.validate(response.body);
  });

  it("should return cards with Closed and Stolen statuses, Closed limited by closedAt", async ({
    callAPI,
    ctx,
  }) => {
    const closedRecentTestCards = getTestCards(ctx).filter(
      ({ statusCode, closedAt }) => statusCode == CardStatus.Closed && closedAt == closedAtRecent,
    );

    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        status: [CardStatus.Closed, CardStatus.Stolen].join(","),
        excludeclosedbefore: new Date(new Date(closedAtRecent).getTime() - 1).toISOString(),
      },
    };
    const response = await callAPI<IPaginatedResponse<ICard>>(options);

    Expect.paginatedResponse(response);
    expect(response.body.items).to.have.length.above(0);

    const closedCards = response.body.items.filter(
      ({ statusCode }) => statusCode == CardStatus.Closed,
    );

    expect(closedCards).to.have.length.lessThan(response.body.items.length);
    expect(closedCards).to.have.length(closedRecentTestCards.length);

    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardList");
    await validator.validate(response.body);
  });

  it("should return own cards", async ({ callAPI, ctx }) => {
    const options = {
      httpMethod: "GET",
      url: "/v3.0/me",
    };
    const response = await callAPI<IPaginatedResponse<ICard>>(options);
    Expect.paginatedResponse<ICard>(response);
    expect(response.body.items.length).to.be.above(0);

    response.body.items.forEach((card) => {
      expect(card.orgID).to.equal(ctx.user.orgID);
      expect(card.cardholderID).to.equal(ctx.user.ID);
      expect(card.type).to.not.equal("mfa");

      Expect.validSchema(card, swagger.definitions, "Card");
    });
  });

  it("should validate my cards schema", async ({ callAPI, ctx }) => {
    // intentionally incorrect entry
    const entry: any = {
      cardholderID: ctx.user.ID,
      cardProgramInstanceID: "MY_ACTIVE_DEBIT_PROGRAM",
      cardReferenceID: "110511853817",
      ID: "8faf8762-fedc-4582-110511853817",
      last4: "1234",
      orgID: ctx.user.orgID,
      key: "8faf8762-fedc-4582-110511853817",
      statusCode: CardStatus.Open,
      timeStamp: "2017-07-27T19:58:02.137Z",
      type: "debit",
    };
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: entry,
    });

    const options = {
      httpMethod: "GET",
      url: "/v3.0/me",
    };
    const error = await callAPI(options).catch((e) => e);
    Expect.httpInvalidRequest(error, /^Invalid request. Missing required parameter/gu);
  });

  it("should return transactions", async ({ callAPI }) => {
    const response = await callAPI<{ items: ICard[]; limit: number }>({
      httpMethod: "GET",
      url: "/v3.0/{cardID}/activity",
      pathParams: {
        cardID: "8faf8762-fedc-4582-110511853817",
      },
    });

    Expect.httpSuccess(response);
    expect(response.body.limit).to.equal(500000);
    expect(response.body.items.length).to.equal(0);

    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardActivity");
    await validator.validate(response.body);
  });

  it("should return pending,posted transactions", async ({ callAPI }) => {
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{cardID}/activity",
      pathParams: {
        cardID: "8faf8762-fedc-4582-110511853817",
      },
      queryParams: {
        status: "pending,posted",
      },
    });

    Expect.httpSuccess(response);

    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardActivity");
    await validator.validate(response.body);
  });

  it("should return pending bloc first in transactions", async ({ callAPI }) => {
    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{cardID}/activity",
      pathParams: {
        cardID: "8faf8762-fedc-4582-110511853817",
      },
      queryParams: {
        showpendingfirst: "true",
      },
    });

    Expect.httpSuccess(response);

    const validator = new Validators.RequestValidator(swagger.definitions, "PaginatedCardActivity");
    await validator.validate(response.body);
  });
});
