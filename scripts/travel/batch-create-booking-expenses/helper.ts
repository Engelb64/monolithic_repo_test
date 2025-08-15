import type { BookingType } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

// List comes from https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/462880829/Samples+for+creating+testing+data
export const testOrgList = {
  "9136c7f0-180f-46ea-9047-d239ae953de6": {
    name: "Spotnana Stage Org",
    orgID: "9136c7f0-180f-46ea-9047-d239ae953de6",
    spenderUserID: "6358000eb0e8d002d0c6aa34",
    cardReferenceID: "367P97M6D7",
    spender: {
      userID: "6358000eb0e8d002d0c6aa34",
      cardReferenceID: "367P97M6D7",
      cardLast4: "9008",
      email: "sp_card@example.com",
    },
    guest: {
      email: "ang@example.com",
      firstName: "AT-AT",
      lastName: "Ong",
    },
  },
  "ad9c29fa-aab7-4dba-9b46-70c2ebda142c": {
    name: "Purple Husky",
    orgID: "ad9c29fa-aab7-4dba-9b46-70c2ebda142c",
    spenderUserID: "64d6769e0c762c8912264f7e",
    cardReferenceID: "TEST-11cb4672",
  },
  "cfb4afbc-e883-4dfb-9f90-522be42b5242": {
    name: "Blue Gill",
    orgID: "cfb4afbc-e883-4dfb-9f90-522be42b5242",
    spenderUserID: "64dcffe7777932238949c433",
    cardReferenceID: "TEST-2f088652",
  },
  "a3443502-1557-4aec-955d-0a2816faefcb": {
    name: "Wu Tang Klan",
    orgID: "a3443502-1557-4aec-955d-0a2816faefcb",
    spenderUserID: "64c03abb94176aacd724ed91",
    cardReferenceID: "TEST-788b24de",
  },
  "1c6ba2bd-1bd8-4997-9874-de3b4cebdae8": {
    name: "SquareYoYo",
    orgID: "1c6ba2bd-1bd8-4997-9874-de3b4cebdae8",
    spenderUserID: "64d12672d01d9719c48056a6",
    cardReferenceID: "TEST-88ccfabd",
  },
  "0751d556-1fd4-441e-9cf4-df50f1d24633": {
    name: "Green Turtle",
    orgID: "0751d556-1fd4-441e-9cf4-df50f1d24633",
    spenderUserID: "64dba1be161451297f32d640",
    cardReferenceID: "TEST-b8828d7d",
  },
  "3a6ccd16-9422-48a1-a7b2-b98c8d939ffd": {
    name: "Test3A",
    orgID: "3a6ccd16-9422-48a1-a7b2-b98c8d939ffd",
    spenderUserID: "6360538f9185c29ada9d1cfc",
    cardReferenceID: "TGSTAGE01",
  },
  // CAD currency
  "ccc03ca4-3296-41fd-ae4d-4401febc4f1e": {
    name: "Dinosaur Robots",
    orgID: "ccc03ca4-3296-41fd-ae4d-4401febc4f1e",
    spenderUserID: "651af3dc46dbec2c11c51725",
    cardReferenceID: "TEST-204b9519",
  },
  "1a91d36b-bef9-4cd1-84df-9c1e036c080a": {
    name: "Kayem Food Clone",
    orgID: "1a91d36b-bef9-4cd1-84df-9c1e036c080a",
    spenderUserID: "651af58346dbec2c11c51779",
    cardReferenceID: "TEST-43989033",
  },
  "24257fba-b4e7-45d5-a858-e31b521049a3": {
    name: "Every Nation Clone",
    orgID: "24257fba-b4e7-45d5-a858-e31b521049a3",
    spenderUserID: "651af9ede9ae193536d6c146",
    cardReferenceID: "TEST-fc2b4bce",
  },
  "b09ea880-9f75-4625-aed9-633e43ef4c60": {
    name: "Raining Rose Clone",
    orgID: "b09ea880-9f75-4625-aed9-633e43ef4c60",
    spenderUserID: "651b4d616b9a1da8aab6bafc",
    cardReferenceID: "TEST-07f5f356",
  },
};

export type BookingExpenseBody = {
  bookingType: BookingType;
  cardReferenceID: string;
  isOOP: boolean;
  userID: string;
  operations?: string[];
  scenario?: string;
};

export const createBookingExpense = async (
  ctx: IContext,
  orgID: string,
  body: BookingExpenseBody,
) => {
  const request = Utils.getLambdaServiceRequest(
    "utils",
    3,
    0,
    "POST",
    "/v3.0/synthetic/booking-matching",
    ctx,
  );
  request.queryParams = {
    orgid: orgID,
  };
  request.body = body;
  const res = await request.send();
  return res;
};

export const updateExpensePurpose = async ({
  ctx,
  orgID,
  expenseID,
  body,
}: {
  body: { purpose: string };
  ctx: IContext;
  expenseID: string;
  orgID: string;
}) => {
  const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "PUT", "/v3.0/{expenseID}", ctx);
  request.pathParams = { expenseID };
  request.queryParams = {
    orgid: orgID,
  };
  request.body = body;
  const res = await request.send();
  return res;
};
