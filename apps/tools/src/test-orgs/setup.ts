import { S3 } from "aws-sdk";

import { FeatureTogglesV2, getCtx, RoleCode } from "@core/common";
import { fake } from "@core/fake-data";

import { main as generateUsersCSV } from "../orgs";
import { Invoker } from "../utils/Invoker";

const env = process.env.TSID_ENVIRONMENT ?? "dev";
const s3 = new S3({ region: "us-west-2" });
const dataBucket = "test-orgs-bucket";

function generateRandomName() {
  fake.seed();
  return `TEST-${Math.floor(Math.random() * 98) + 1}-${fake.color.human()}-${fake.animal
    .type()
    .replace(/\s/g, "-")}`;
}

async function sleep(delay: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, delay);
  });
}

async function createOrg(name: string, currencyCode: string, slot: string) {
  const invoker = new Invoker("organizations", slot, env);
  const body = {
    name,
    currencyCode,
    timezone: "America/Los_Angeles",
    verified: true,
    shippingAddress: {
      address1: "Address 1 street",
      city: "City",
      country: "USA",
      postalCode: "00001",
      state: "US",
    },
    sandbox: true,
  };

  try {
    const result: any = await invoker.send("POST", "/v3.0", { body });

    if (result.errorMessage || !result.ID) {
      throw new Error(result.errorMessage || result.body || result);
    }

    return {
      ...body,
      ...result,
    };
  } catch (e) {
    console.error("Error creating new org", e);
    throw e;
  }
}

async function setOrgsToggles(orgID: string, toggles: Record<string, boolean>): Promise<void> {
  if (!toggles) {
    return;
  }

  const enabled: string[] = [];
  const disabled: string[] = [];

  for (const name in toggles) {
    if (toggles[name]) {
      enabled.push(name);
    } else {
      disabled.push(name);
    }
  }

  const ctx = getCtx();

  if (enabled.length) {
    await FeatureTogglesV2.enableToggles(enabled, orgID, ctx);
  }

  if (disabled.length) {
    await FeatureTogglesV2.disableToggles(disabled, orgID, ctx);
  }

  return;
}

async function createCardProgram(orgID: string, slot: string) {
  const invoker = new Invoker("organizations", slot, env);
  const params = {
    body: {
      programID: "Comdata Credit",
      comdataID: {
        accountCode: `TEST-AC-${orgID.slice(0, 8)}`,
        customerID: `TEST-CI-${orgID.slice(0, 8)}`,
      },
    },
    path: {
      organizationID: orgID,
    },
  };

  try {
    const result: any = await invoker.send("POST", "/v3.0/{organizationID}/cardprograms", params);

    if (result.errorMessage || !result.ID) {
      throw new Error(result.errorMessage || result.body || result);
    }

    return result;
  } catch (e) {
    console.error("Error creating new org", e);
    throw e;
  }
}

async function importGeneralLedger(orgID: string, dataPath: string, slot: string) {
  if (!dataPath) return;

  const invoker = new Invoker("generalledger", slot, env);
  invoker.setUser({ roles: [RoleCode.FM], orgID });

  const params: S3.GetObjectRequest = {
    Bucket: dataBucket,
    Key: dataPath,
  };

  const data = await s3.getObject(params).promise();
  const glData = data.Body?.toString().split("\n") ?? [];
  glData.shift();
  const glAccounts = glData.map((glString: string) => {
    let name, code;
    if (glString.includes('"')) {
      [name, code] = glString.split('",');
      name = name.replace('"', "");
    } else {
      [name, code] = glString.split(",");
    }

    return { name: name.trim(), code: code.trim() };
  });

  const body = { glAccounts };

  try {
    await invoker.send("POST", "/v3.0/bulkcreate", { body });
    return;
  } catch (e) {
    console.error(`Error importing generalLedger accounts from ${dataBucket}/${dataPath}`, e);
    throw e;
  }
}

async function getExpenseFieldID(orgID: string, slot: string) {
  const invoker = new Invoker("forms", slot, env);
  invoker.setUser({ roles: [RoleCode.FM], orgID });

  const query = { showcentermanagedfields: "true" };

  try {
    const result: any = await invoker.send("GET", "/v3.0/fields", { query });

    if (result.errorMessage || !result.length) {
      throw new Error(result.errorMessage || `Cannot get fields for org ${orgID}`);
    }

    const expenseTypeField = result.find(
      (item) => item.name === "Expense Type" && item.property === "expenseTypeID",
    );
    return expenseTypeField.ID;
  } catch (e) {
    console.error("Error getting ExpenseFieldID", e);
    throw e;
  }
}

async function importExpenseTypes({
  dataPath,
  expenseFieldID,
  orgID,
  slot,
}: {
  dataPath: string;
  expenseFieldID: string;
  orgID: string;
  slot: string;
}) {
  if (!dataPath) return;

  const invoker = new Invoker("forms", slot, env);
  invoker.setUser({ roles: [RoleCode.FM], orgID });

  const params = {
    path: {
      fieldID: expenseFieldID,
    },
    body: {
      fileName: dataPath,
      bucket: dataBucket,
      expenseTypesImport: true,
    },
  };

  try {
    await invoker.send("PUT", "/v3.0/fields/{fieldID}/values/importlistitems", params);
    return;
  } catch (e) {
    console.error(`Error importing expenseTypes from ${dataBucket}/${dataPath}`, e);
    throw e;
  }
}

async function importCostCenters(orgID: string, dataPath: string, slot: string) {
  if (!dataPath) return;

  const invoker = new Invoker("costcenters", slot, env);
  invoker.setUser({ roles: [RoleCode.FM], orgID });
  const body = {
    fileName: dataPath,
    bucket: dataBucket,
  };

  try {
    await invoker.send("PUT", "/v3.0/import", { body });
    return;
  } catch (e) {
    console.error(`Error importing costCenters from ${dataBucket}/${dataPath}`, e);
    throw e;
  }
}

async function createRootCostCenter(orgID: string, slot: string) {
  const invoker = new Invoker("costcenters", slot, env);

  const params = {
    query: {
      orgid: orgID,
    },
    body: {
      name: "Root",
    },
  };

  try {
    const result: any = await invoker.send("POST", "/v3.0", params);

    if (result.errorMessage || !result.ID) {
      throw new Error(result.errorMessage || result.body || result);
    }

    return result;
  } catch (e) {
    console.error("Error creating root costcenter", e);
    throw e;
  }
}

async function createMainFM({
  orgID,
  fmEmail,
  costcenterID,
  slot,
}: {
  costcenterID: string;
  fmEmail: string;
  orgID: string;
  slot: string;
}) {
  const invoker = new Invoker("users", slot, env);
  const params = {
    query: {
      orgid: orgID,
      noemailvalidation: "true",
      nowelcomeemail: "true",
    },
    body: {
      orgID,
      loginID: fmEmail,
      password: "StandardFMPass#01",
      emailAddress: fmEmail,
      lastName: "Center",
      firstName: "Admin",
      roles: [RoleCode.FM],
      costCenterIDs: [costcenterID],
      defaultCostCenterID: costcenterID,
      billingAddress: {
        address: "Address str, 1",
        city: "Synthcity",
        state: "NO",
        postalCode: "00000",
        country: "USA",
      },
    },
  };

  try {
    const result: any = await invoker.send("POST", "/v3.0", params);
    if (result.errorMessage || !result.ID) {
      throw new Error(result.errorMessage || result.body || result);
    }

    return {
      ID: result.ID,
      loginID: params.body.loginID,
    };
  } catch (e) {
    console.error("Error creating main FM user", e);
    throw e;
  }
}

async function importUsers(orgID: string, dataPath: string, slot: string) {
  if (!dataPath) return;

  const invoker = new Invoker("jobs", slot, env);
  invoker.setUser({ roles: [RoleCode.FM], orgID });
  const body = {
    fileName: dataPath,
    type: "importUsers",
    bucket: dataBucket,
  };

  try {
    await invoker.send("POST", "/v3.0/users/import", { body });
    return;
  } catch (e) {
    console.error(`Error importing users from ${dataBucket}/${dataPath}`, e);
    throw e;
  }
}

async function createDefaultPolicy(orgID: string, dataPath: string, slot: string) {
  try {
    const flagsInvoker = new Invoker("flags", slot, env);
    flagsInvoker.setUser({ roles: [RoleCode.FM], orgID });

    const expensesInvoker = new Invoker("expenses", slot, env);
    expensesInvoker.setUser({ roles: [RoleCode.FM], orgID });
    const params: S3.GetObjectRequest = {
      Bucket: dataBucket,
      Key: dataPath,
    };

    const data = await s3.getObject(params).promise();
    const policy = JSON.parse(data.Body?.toString() ?? "{}");
    const { delinquentFlag, approvalFlag } = policy;

    const delinquentFlagID = await flagsInvoker
      .send("POST", "/v3.0", { body: delinquentFlag })
      .then((result: any) => result.ID);
    const approvalFlagID = await flagsInvoker
      .send("POST", "/v3.0", { body: approvalFlag })
      .then((result: any) => result.ID);
    const defaultPolicy = JSON.parse(
      JSON.stringify(policy.defaultPolicy)
        .replace(new RegExp("{{delinquentFlagID}}", "g"), delinquentFlagID)
        .replace(new RegExp("{{approvalFlagID}}", "g"), approvalFlagID),
    );

    const defaultPolicyID = await expensesInvoker
      .send("POST", "/v3.0/policies", { body: defaultPolicy })
      .then((result: any) => result.ID);
    await expensesInvoker.send("POST", "/v3.0/policies/mappings", {
      body: { policyID: defaultPolicyID },
    });

    return;
  } catch (e) {
    console.error("Error creating default policy", e);
    throw e;
  }
}

export async function populateTestOrg({
  orgID,
  configs,
  userRoles,
  slot,
}: {
  configs: any;
  orgID: string;
  slot: string;
  userRoles: any;
}) {
  const usersParams = {
    orgID,
    cardLimit: 100,
    domainName: orgID.slice(0, 8),
    userRoles,
  };

  try {
    await importCostCenters(orgID, configs.costcenters, slot);
  } catch (e) {
    console.error("importCostCenters error", e);
  }

  try {
    await generateUsersCSV(usersParams);
    await importUsers(orgID, `orgdata/${orgID}/Users.csv`, slot);
  } catch (e) {
    console.error("importUsers error", e);
  }

  try {
    await importGeneralLedger(orgID, configs.generalLedger, slot);
  } catch (e) {
    console.error("importGeneralLedger error", e);
  }

  try {
    await createDefaultPolicy(orgID, configs.policy, slot);
  } catch (e) {
    console.error("createDefaultPolicy error", e);
  }

  try {
    const expenseFieldID = await getExpenseFieldID(orgID, slot);
    await importExpenseTypes({ orgID, expenseFieldID, dataPath: configs.expenseTypes, slot });
  } catch (e) {
    console.error("importExpenseTypes error", e);
  }
}

export async function setupTestOrg(params: any, slot: string) {
  console.log("Creating new test org with params:", JSON.stringify(params));
  const currencyCode = params.currencyCode || "USD";
  const { name: inputName, toggles, fmEmail } = params;
  let name: string = inputName;

  if (!name) {
    name = generateRandomName();
  } else if (!name.startsWith("TEST-")) {
    name = `TEST-${name}`;
  }

  const org = await createOrg(name, currencyCode, slot);
  const errors: unknown[] = [];
  let cardProgram, rootCC, mainFM;
  try {
    cardProgram = await createCardProgram(org.ID, slot);
  } catch (e) {
    errors.push(e);
  }

  try {
    await setOrgsToggles(org.ID, toggles);
  } catch (e) {
    errors.push(e);
  }

  try {
    rootCC = await createRootCostCenter(org.ID, slot);
  } catch (e) {
    errors.push(e);
  }

  try {
    mainFM = await createMainFM({
      orgID: org.ID,
      costcenterID: rootCC.ID,
      fmEmail,
      slot,
    });
  } catch (e) {
    errors.push(e);
  }

  const orgData = { ...org, cardProgram, user: mainFM, errors };

  console.log("New org created.", JSON.stringify(orgData));

  return orgData;
}

export async function getCardsForOrg(orgID: string, slot: string, numberRetries = 3) {
  const cardsInvoker = new Invoker("cards", slot, env);
  cardsInvoker.setUser({ roles: [RoleCode.FM], orgID });
  let retry = numberRetries;

  const response: any = await cardsInvoker.send("GET", "/v3.0", { query: { limit: 1000 } });
  const tempTokens: string[] = response.items
    ?.filter(
      (card) => card.statusCode === "IssuedInactive" && !card.cardReferenceID.startsWith("TEST-"),
    )
    .map((card) => card.cardReferenceID);

  if (!tempTokens.length && retry >= 0) {
    await sleep(5000);
    return getCardsForOrg(orgID, slot, --retry);
  }

  return tempTokens;
}

export async function provisionAllCards(orgID: string, slot: string) {
  const utilsInvoker = new Invoker("utils", slot, env);
  const errors: { cardToken?; error? }[] = [];
  const cardTokens: string[] = [];
  const tempTokens = await getCardsForOrg(orgID, slot);

  while (tempTokens.length) {
    const cardToken = tempTokens.shift();
    const result: any = await utilsInvoker
      .send("POST", "/v3.0/synthetic/card/{cardToken}/provision", { path: { cardToken } })
      .catch((e) => errors.push({ error: e.message || e.name || e, cardToken }));
    await sleep(5000); // give cards 5 seconds to finish provisioning before updating its status
    await utilsInvoker
      .send("POST", "/v3.0/synthetic/card/{cardToken}/status", {
        path: { cardToken: result.cardToken },
        body: { status: "Open" },
      })
      .catch((e) => errors.push({ error: e.message || e.name || e, cardToken: result.cardToken }));
    cardTokens.push(result.cardToken);
  }

  if (errors.length) {
    console.log(
      `${errors.length} errors occurred on cards provisioning`,
      JSON.stringify(errors, null, " "),
    );
  }

  return cardTokens;
}

export async function fileExists(path: string) {
  const params: S3.HeadObjectRequest = {
    Bucket: dataBucket,
    Key: path,
  };

  return await s3
    .headObject(params)
    .promise()
    .then(() => true)
    .catch(() => false);
}
