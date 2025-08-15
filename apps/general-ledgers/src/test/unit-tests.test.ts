import { describe, expect } from "vitest";

import { type IPaginatedResponse } from "@core/common";
import { Expect } from "@core/test-utils";

import { apiBaseURI } from "../consts";
import type { GeneralLedgerAccount } from "../types";
import { beforeEach, it, setup } from "./setup-unit-tests";
import {
  bulkCreateGeneralLedgerAccounts,
  createGeneralLedgerAccount,
  deleteGeneralLedgerAccount,
  // getMockEvents,
  isAscending,
  // mockOrgID,
  updateGeneralLedgerAccount,
  userFM,
  // writeEvents,
} from "./utils";

describe("======= 📒 GeneralLedger Unit Tests 📒 =======", () => {
  beforeEach(setup);

  it("should return an array of org's GL table", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 }, // make sure we get them all
    };

    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    Expect.validContextSchema(response.body, ctx, "GeneralLedger");
    expect(response.body.items.length).to.equal(145);
  });

  it("should return GL codes sorted by code ascending ", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 }, // make sure we get them all
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    expect(response).to.exist;
    expect(isAscending(response.body?.items)).to.be.true;
  });

  it("should return singleton GL Account (by query param)", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    const code = 1600;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { code },
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);

    expect(response).to.exist;
    expect(response.body?.items[0]?.code).to.equal(code.toString());
    expect(response.body?.items[0]?.name).to.equal("Office Equipment");
  });

  it("should return 404 for invalid GL Account ?code", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { code: "0" },
    };

    const response = await callApi<{ errorMessage: string }>(request);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(404);
    expect(response.body?.errorMessage).to.equal("Not found.");
  });

  it("should return singleton GL Account (by ID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;
    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{glAccountID}`,
      pathParams: { glAccountID: "ID1600" },
    };

    const response = await callApi<GeneralLedgerAccount>(request);
    expect(response).to.exist;
    expect(response.body?.ID).to.equal("ID1600");
    expect(response.body?.name).to.equal("Office Equipment");
  });

  it("should create a new GL Account and return ID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account",
      code: "88",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
  });

  it("should create a new GL Account imported from an ERP system", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    let response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "Imported GL Account",
      code: "99",
      externalID: "111",
      connectorID: "TestConnectorID",
      connectorTypeCode: "quickbooks",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
    const glID = response.body!.ID;

    // GET the GL code we just created and ensure all the fields are set correctly
    const getRequest = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{glAccountID}`,
      pathParams: { glAccountID: glID },
    };

    response = await callApi<GeneralLedgerAccount>(getRequest);
    expect(response).to.exist;
    expect(response.body?.ID).to.equal(glID);
    expect(response.body?.externalID).to.equal("111");
    expect(response.body?.connectorID).to.equal("TestConnectorID");
    expect(response.body?.connectorTypeCode).to.equal("quickbooks");
  });

  it("If GL Account is imported it must contain connectorTypeCode", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    let response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "Imported GL Account 2",
      code: "100",
      externalID: "222",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
    const glID = response.body!.ID;

    // GET the GL code we just created has connectorTypeCode set to "quickbooks"
    const getRequest = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{glAccountID}`,
      pathParams: { glAccountID: glID },
    };

    response = await callApi<GeneralLedgerAccount>(getRequest);
    expect(response).to.exist;
    expect(response.body?.ID).to.equal(glID);
    expect(response.body?.externalID).to.equal("222");
    expect(response.body?.connectorID).to.not.exist;
    expect(response.body?.connectorTypeCode).to.equal("quickbooks");
  });

  it("If GL Account is not imported it should not have connectorTypeCode", async ({
    ctx,
    callApi,
  }) => {
    ctx.user = userFM;

    let response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "Imported GL Account 3",
      code: "10",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
    const glID = response.body!.ID;

    // GET the GL code we just created doesn't have connectorTypeCode
    const getRequest = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{glAccountID}`,
      pathParams: { glAccountID: glID },
    };

    response = await callApi<GeneralLedgerAccount>(getRequest);
    expect(response).to.exist;
    expect(response.body?.ID).to.equal(glID);
    expect(response.body?.connectorID).to.not.exist;
    expect(response.body?.connectorTypeCode).to.not.exist;
  });

  it("should return updated array of org's GL table", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account",
      code: "88",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account",
      code: "99",
      externalID: "111",
      connectorID: "TestConnectorID",
      connectorTypeCode: "quickbooks",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 2",
      code: "100",
      externalID: "222",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 3",
      code: "10",
    });

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 },
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    Expect.validContextSchema(response.body, ctx, "GeneralLedger");
    expect(response.body.items.length).to.equal(149);
  });

  it("should update a GL Account", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await updateGeneralLedgerAccount(callApi, "ID1600", {
      name: "Updated GL Account",
      code: "1600",
    });

    expect(response).to.exist;
  });

  it("should return updated singleton GL Account (by query param)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await updateGeneralLedgerAccount(callApi, "ID1600", {
      name: "Updated GL Account",
      code: "1600",
    });

    const code = 1600;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { code },
    };

    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    expect(response).to.exist;
    expect(response.body?.items[0]?.code).to.equal(code.toString());
    expect(response.body?.items[0]?.name).to.equal("Updated GL Account");
  });

  it("should delete a GL Account", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await deleteGeneralLedgerAccount(callApi, "ID1600");

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should return 404 after GL Account deletion (by ID)", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await deleteGeneralLedgerAccount(callApi, "ID1600");

    const request = {
      httpMethod: "GET",
      url: `${apiBaseURI}/{glAccountID}`,
      pathParams: { glAccountID: "ID1600" },
    };

    const response = await callApi<{ errorMessage: string }>(request);

    expect(response.statusCode).to.equal(404);
    expect(response.body?.errorMessage).to.equal("Not found.");
  });

  it("should return updated array of org's GL table", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account",
      code: "88",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account",
      code: "99",
      externalID: "111",
      connectorID: "TestConnectorID",
      connectorTypeCode: "quickbooks",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 2",
      code: "100",
      externalID: "222",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 3",
      code: "10",
    });
    await deleteGeneralLedgerAccount(callApi, "ID1600");

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 }, // make sure we get them all
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    Expect.validContextSchema(response.body, ctx, "GeneralLedger");
    expect(response.body?.items.length).to.equal(148);
  });

  it("should create a new GL Account with externalID and return ID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "89",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
  });

  it("should not create a new GL Account with existing code and name", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "89",
    });

    const response = await createGeneralLedgerAccount<{ errorMessage: string }>(callApi, {
      name: "New GL Account 89",
      code: "89",
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. The specified General Ledger account already exists.",
    );
  });

  it("should not create a new GL Account with existing externalID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "89",
    });

    const response = await createGeneralLedgerAccount<{ errorMessage: string }>(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "0",
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. The specified ERP General Ledger account already synced.",
    );
  });

  it("should create a new GL Account with externalID, without code and return ID", async ({
    ctx,
    callApi,
  }) => {
    ctx.user = userFM;

    const response = await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account 0",
      externalID: "234567",
      code: "0",
    });

    expect(response).to.exist;
    expect(response.body?.ID).to.exist;
  });

  it("should update a GL Account with externalID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    const response = await updateGeneralLedgerAccount(callApi, "ID1605", {
      name: "Updated GL Account 345678",
      code: "1605",
      externalID: "345678",
    });

    expect(response).to.exist;
  });

  it("should not update a GL Account with existing code and name", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "89",
    });

    const response = await updateGeneralLedgerAccount<{ errorMessage: string }>(callApi, "ID1605", {
      name: "New GL Account 89",
      code: "89",
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. The GL Account provided already exists. Please provide a unique gl account.",
    );
  });

  it("should not update a GL Account with existing externalID", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account 0",
      externalID: "234567",
      code: "0",
    });

    const response = await updateGeneralLedgerAccount<{ errorMessage: string }>(callApi, "ID1605", {
      name: "Updated GL Account 234567",
      code: "1605",
      externalID: "234567",
    });

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. The ERP account ID provided already exists. Please provide a unique externalID.",
    );
  });

  it("should return updated GL Account with externalID (by query param)", async ({
    ctx,
    callApi,
  }) => {
    ctx.user = userFM;

    await updateGeneralLedgerAccount(callApi, "ID1605", {
      name: "Updated GL Account 345678",
      code: "1605",
      externalID: "345678",
    });

    const code = 1605;
    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { code },
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    expect(response).to.exist;
    expect(response.body?.items[0]?.code).to.equal(code.toString());
    expect(response.body?.items[0]?.name).to.equal("Updated GL Account 345678");
    expect(response.body?.items[0]?.externalID).to.equal("345678");
  });

  it("should return updated array of org's GL table", async ({ ctx, callApi }) => {
    ctx.user = userFM;

    await createGeneralLedgerAccount(callApi, {
      name: "New GL Account",
      code: "88",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account",
      code: "99",
      externalID: "111",
      connectorID: "TestConnectorID",
      connectorTypeCode: "quickbooks",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 2",
      code: "100",
      externalID: "222",
    });
    await createGeneralLedgerAccount(callApi, {
      name: "Imported GL Account 3",
      code: "10",
    });
    await deleteGeneralLedgerAccount(callApi, "ID1600");
    await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account 89",
      externalID: "123456",
      code: "89",
    });
    await createGeneralLedgerAccount<GeneralLedgerAccount>(callApi, {
      name: "New GL Account 0",
      externalID: "234567",
      code: "0",
    });

    const request = {
      httpMethod: "GET",
      url: apiBaseURI,
      queryParams: { limit: 200 }, // make sure we get them all
    };
    const response = await callApi<IPaginatedResponse<GeneralLedgerAccount>>(request);
    Expect.validContextSchema(response.body, ctx, "GeneralLedger");
    expect(response.body?.items.length).to.equal(150);
  });

  it("should create new gl accounts with ID and return list IDs", async ({ callApi }) => {
    const response = await bulkCreateGeneralLedgerAccounts<{
      appliedChanges: unknown[];
      notAppliedChanges: unknown[];
    }>(callApi, [
      { name: "New GL Account 0", externalID: "234568", code: "1", ID: "12345" },
      { name: "New GL Account 1", externalID: "234569", code: "2", ID: "12356" },
      { name: "New GL Account 2", externalID: "2345610", code: "3", ID: "12347" },
    ]);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body?.appliedChanges.length).to.equal(3);
    expect(response.body?.notAppliedChanges.length).to.equal(0);
  });

  it("should create new gl accounts with and return applied and notApplied changes list", async ({
    callApi,
  }) => {
    const response1 = await bulkCreateGeneralLedgerAccounts<{
      appliedChanges: unknown[];
      notAppliedChanges: unknown[];
    }>(callApi, [
      { name: "New GL Account 0", externalID: "234568", code: "1", ID: "12345" },
      { name: "New GL Account 1", externalID: "234569", code: "2", ID: "12356" },
      { name: "New GL Account 2", externalID: "2345610", code: "3", ID: "12347" },
    ]);

    expect(response1).to.exist;
    expect(
      response1.statusCode,
      // @ts-expect-error TS2339
      `Should succeed, but got ${response1.body?.errorMessage || response1.body}`,
    ).to.equal(200);

    const response2 = await bulkCreateGeneralLedgerAccounts<{
      appliedChanges: unknown[];
      notAppliedChanges: unknown[];
    }>(callApi, [
      { name: "New GL Account 0", externalID: "2345611", code: "4" },
      { name: "New GL Account 1", externalID: "2345612", code: "2" },
      { name: "New GL Account 2", externalID: "234569", code: "6" },
    ]);

    expect(response2).to.exist;
    expect(
      response2.statusCode,
      // @ts-expect-error TS2339
      `Should succeed, but got ${response2.body?.errorMessage || response2.body}`,
    ).to.equal(200);
    expect(response2.body?.appliedChanges.length).to.equal(1);
    expect(response2.body?.notAppliedChanges.length).to.equal(2);
  });
});
