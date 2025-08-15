import { S3 } from "aws-sdk";
import _ from "lodash";

import { RoleCode, Utils } from "@core/common";
import { fake } from "@core/fake-data";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

const headerColumns = [
  "firstName",
  "lastName",
  "emailAddress",
  "employeeID",
  "phone",
  "FM",
  "delegateTo",
  "orderCard",
  "cardLimit",
  "defaultApprover",
  "address1",
  "address2",
  "city",
  "state",
  "zipCode",
  "country",
  "insightsCostCenter",
  "defaultCostCenter",
  "costCenters",
  "welcomeEmail",
];

async function getUsersByPages({
  params,
  invoker,
  list = [],
  offset,
}: {
  params: IOrgData;
  invoker?: Invoker;
  list?: any[];
  offset?: string;
}): Promise<any[]> {
  let usersList = list;
  let userInvoker = invoker;
  if (!userInvoker) {
    userInvoker = new Invoker("users", params.slot || "stable", params.env);
  }
  if (!params.orgID) throw new Error("orgID is required to get users");

  const query: { archived: string; limit: string; orgid: string; offset?: string } = {
    orgid: params.orgID,
    limit: "100",
    archived: "true",
  };

  if (offset) {
    query.offset = offset;
  }

  const result: any = await userInvoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: { query },
  });

  if (result.items) {
    usersList = [...usersList, ...result.items];
  }

  if (result.pagination.offset) {
    return getUsersByPages({
      params,
      invoker: userInvoker,
      list: usersList,
      offset: result.pagination.offset,
    });
  }

  return usersList;
}

function prepareUser(user: any, orgDomain: string, sanitize = true): any {
  user.employeeID = user.ID;

  if (sanitize) {
    fake.seed();
    user.firstName = fake.name.firstName().replace("'", "");
    user.lastName = fake.name.lastName().replace("'", "");
    user.emailAddress = `${user.firstName.toLowerCase()}.${user.lastName.toLowerCase()}@${orgDomain}`;
    user.phone = fake.helpers.replaceSymbols("##########");
    user.state = fake.location.state({ abbreviated: true });
    user.city = fake.location.city();
    user.zipCode = fake.location.zipCode();
    user.address1 = fake.location.streetAddress();
    user.address2 = fake.location.secondaryAddress();
    user.country = "USA";
  } else {
    user.country = user.billingAddress?.country;
    user.state = user.billingAddress?.state;
    user.city = user.billingAddress?.city;
    user.zipCode = user.billingAddress?.postalCode;
    user.address1 = user.billingAddress?.address;
    user.address2 = user.billingAddress?.address2;
  }

  return user;
}

function remapUser({
  user,
  idToEmail,
  dtCount,
  ccCount,
  iccCount,
}: {
  ccCount: number;
  dtCount: number;
  iccCount: number;
  idToEmail: Record<string, string>;
  user: any;
}): any {
  const rowData: string[] = [];

  const handleMultiRow = (field: string, key: string, count: number): string => {
    const result: string[] = (_.get(user, field, []) || []).map((item) => item[key]);
    while (result.length < count) {
      result.push("");
    }
    return result.join(",");
  };

  for (const column of headerColumns) {
    switch (column) {
      case "address1":
      case "address2":
        rowData.push(`"${user[column]}"`);
        break;
      case "delegateTo":
        rowData.push(handleMultiRow("delegateOf", "ID", dtCount));
        break;
      case "costCenters":
        rowData.push(handleMultiRow("costCenters", "name", ccCount));
        break;
      case "insightsCostCenter":
        rowData.push(handleMultiRow("insightsViewerOf.costCenters", "name", iccCount));
        break;
      case "defaultCostCenter":
        rowData.push(user.defaultCostCenter?.name);
        break;
      case "FM": {
        const isFM = user.roles?.indexOf(RoleCode.FM) >= 0 ? "yes" : "no";
        rowData.push(isFM);
        break;
      }
      case "orderCard": {
        const orderCard = user.cards?.length ? "yes" : "no";
        rowData.push(orderCard);
        break;
      }
      case "cardLimit":
        rowData.push("1000");
        break;
      case "defaultApprover": {
        let email = "";
        const defaultApproverID = idToEmail[user.defaultApprover?.ID];
        if (user.defaultApprover?.ID && defaultApproverID) {
          email = defaultApproverID;
        }
        rowData.push(email);
        break;
      }
      case "welcomeEmail":
        rowData.push("No");
        break;
      default:
        rowData.push(user[column]);
        break;
    }
  }

  return {
    rowData: rowData.join(","),
  };
}

function prepareHeader({
  columns,
  dtCount,
  ccCount,
  iccCount,
}: {
  ccCount: number;
  columns: string[];
  dtCount: number;
  iccCount: number;
}): string {
  const result: string[] = [];
  let count;
  for (const column of columns) {
    switch (column) {
      case "delegateTo":
        count = dtCount;
        break;
      case "costCenters":
        count = ccCount;
        break;
      case "insightsCostCenter":
        count = iccCount;
        break;
      default:
        count = 1;
        break;
    }

    for (let i = 0; i < count; i++) {
      result.push(column);
    }
  }

  return result.join(",");
}

function getUsersData(orgDomain: string, users: any[]): string {
  const IDtoEmailMap: Record<string, string> = {};
  let dtCount = 1,
    ccCount = 1,
    iccCount = 1;

  const preparedUsers = users.map((user) => {
    const dtLength = (user.delegateOf || []).length;
    const ccLength = (user.costCenters || []).length;
    const iccLength = (user.insightsViewerOf?.costCenters || []).length;

    dtCount = dtLength > dtCount ? dtLength : dtCount;
    ccCount = ccLength > ccCount ? ccLength : ccCount;
    iccCount = iccLength > iccCount ? iccLength : iccCount;

    const preparedUser = prepareUser(user, orgDomain);
    IDtoEmailMap[preparedUser.ID] = preparedUser.emailAddress;
    return preparedUser;
  });

  const rows: string[] = [prepareHeader({ columns: headerColumns, dtCount, ccCount, iccCount })];

  for (const user of preparedUsers) {
    const remapData = remapUser({ user, idToEmail: IDtoEmailMap, dtCount, ccCount, iccCount });
    rows.push(remapData.rowData);
  }

  return rows.join("\n");
}

async function setUsers(params: IOrgData, data: string): Promise<void> {
  const { orgID, env, slot } = params;
  const s3 = new S3({ region: "us-west-2" });
  const invoker = new Invoker("jobs", slot || "stable", env);
  const bucket = "test-orgs-bucket";
  const key = `orgdata/${orgID}/users.csv`;
  await s3
    .upload({
      Bucket: bucket,
      Key: key,
      Body: data,
      ContentType: "text/csv",
    })
    .promise();

  const body = {
    bucket,
    fileName: key,
    type: "importUsers",
  };
  invoker.setUser({ roles: [RoleCode.FM], orgID });
  await invoker.send("POST", "/v3.0/users/import", { body });
  return;
}

async function getNewUsers(
  params: IOrgData,
  expectedNumber: number,
  retryCount = 5,
): Promise<any[]> {
  const newUsers = await Utils.retry(
    async () => await getUsersByPages({ params }),
    async () => {
      await Utils.wait(30000);
      return true;
    },
    10,
  );

  if (newUsers.length < expectedNumber && retryCount > 0) {
    await Utils.wait(30000);
    return getNewUsers(params, expectedNumber, retryCount - 1);
  }

  return newUsers;
}

export async function createShadowFM(
  params: IOrgData,
  costCenterID: string,
  results: any,
): Promise<void> {
  const { orgID, org, env, slot } = params;
  const invoker = new Invoker("users", slot, env);
  const orgDomain = `${org?.name.toLowerCase().replace(/[^a-zA-Z0-9-_]+|\s/g, "-")}.domain`;
  const fmEmail = `fm@${orgDomain}`;
  const standardPassword = "StandardFMPass#01";
  const requestParams = {
    query: {
      orgid: orgID,
      noemailvalidation: "true",
      nowelcomeemail: "true",
    },
    body: {
      orgID,
      loginID: fmEmail,
      password: standardPassword,
      emailAddress: fmEmail,
      lastName: "Center",
      firstName: "Admin",
      roles: [RoleCode.FM],
      costCenterIDs: [costCenterID],
      defaultCostCenterID: costCenterID,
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
    const result: any = await invoker.sendWithRetry({
      method: "POST",
      resourcePath: "/v3.0",
      params: requestParams,
    });

    results.org.shadowFM = {
      ID: result.ID,
      loginID: fmEmail,
      password: standardPassword,
    };
  } catch (e) {
    results.org.errors = {
      description: `Could not create shadow FM ${fmEmail}`,
      // @ts-expect-error TS18046
      cause: e.message || e.name || e,
    };
    console.error("Error creating main FM user", e);
  }

  return;
}

export async function copyUsers(src: IOrgData, dest: IOrgData): Promise<any[]> {
  console.log("Copying users...");

  const orgDomain = `${dest.org?.name.toLowerCase().replace(/[^a-zA-Z0-9-_]+|\s/g, "-")}.domain`;
  const users = await getUsersByPages({ params: src });
  const data = getUsersData(orgDomain, users);
  await setUsers(dest, data);
  const newUsers = await getNewUsers(dest, users.length);
  console.log(`Copied ${newUsers.length}/${users.length} users...`);
  return newUsers;
}
