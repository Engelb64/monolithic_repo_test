import { S3 } from "aws-sdk";

import { RoleCode } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

const service = "forms";

async function getFields(params: IOrgData): Promise<any[]> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  const requestParams = {
    query: { orgid: orgID },
  };

  const result = (await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0/fields",
    params: requestParams,
  })) as any[];

  return result.filter((item) => !item.isCenterManaged && !item.isDeleted);
}

function getFirstFM(users: any): any {
  return Object.values(users).find((user: any) => user.roles.includes(RoleCode.FM));
}

async function setFields({
  params,
  fields,
  users,
  rules,
}: {
  fields: any[];
  params: IOrgData;
  rules: any[];
  users: any[];
}): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  const newFields: unknown[] = [];
  const errors: any = [];

  for (const field of fields) {
    const newUser = users[field.creatorID] || getFirstFM(users);
    invoker.setUser({
      ID: newUser.ID,
      roles: [RoleCode.FM],
      orgID,
    });

    const requestParams: any = {
      query: { orgid: orgID },
      body: {
        name: field.name,
        description: field.description || "",
        uiType: field.uiType,
        defaultValue: field.defaultValue,
        useMultiSetMap: field.useMultiSetMap,
        canBeUsedOn: field.canBeUsedOn,
        status: field.status,
        valueType: field.valueType,
        valuesDataSource: field.valuesDataSource,
        isUserDefined: true,
      },
    };

    if (field.mappingRuleID) {
      const rule = rules.find((r) => r.oldID === field.mappingRuleID);
      if (rule) {
        requestParams.body.mappingRuleID = rule.ID;
      }
    }

    try {
      const result = (await invoker.send("POST", "/v3.0/fields", requestParams)) as any;
      newFields.push({ ...requestParams.body, oldID: field.ID, ID: result.ID });
    } catch (e) {
      errors.push({
        originalID: field.ID,
        name: field.name,
        // @ts-expect-error TS18046
        cause: e.message || e.name || e,
      });

      console.log(`Could not create field ${field.name}, error:`, e);
    }
  }

  return { newFields, errors };
}

async function getValues(params: IOrgData, fieldID: string): Promise<string> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  const requestParams = {
    query: { orgid: orgID },
    path: {
      fieldID,
    },
  };

  let result;

  try {
    result = (await invoker.sendWithRetry({
      method: "GET",
      resourcePath: "/v3.0/fields/{fieldID}/values/export",
      params: requestParams,
    })) as string;
  } catch (e) {
    console.log(`Error getting values for field ${fieldID}, error:`, e);
  }

  return result;
}

async function setValues(params: IOrgData, data: string, fieldID: string): Promise<void> {
  if (typeof data !== "string") {
    return;
  }

  const { orgID, env, slot } = params;
  const s3 = new S3({ region: "us-west-2" });
  const invoker = new Invoker(service, slot || "stable", env);
  const bucket = "test-orgs-bucket";
  const key = `orgdata/${orgID}/fieldValues-${fieldID}.csv`;
  await s3
    .upload({
      Bucket: bucket,
      Key: key,
      Body: data,
      ContentType: "text/csv",
    })
    .promise();

  const requestParams = {
    query: { orgid: orgID },
    path: {
      fieldID,
    },
    body: {
      fileName: key,
      bucket,
      expenseTypesImport: true,
    },
  };

  try {
    await invoker.send("PUT", "/v3.0/fields/{fieldID}/values/importlistitems", requestParams);
  } catch (e) {
    console.log(`Could not import values for field ${fieldID}, error:`, e);
  }

  return;
}

async function copyValues({
  src,
  dest,
  oldFieldID,
  newFieldID,
}: {
  dest: IOrgData;
  newFieldID: string;
  oldFieldID: string;
  src: IOrgData;
}): Promise<void> {
  const fieldValues = await getValues(src, oldFieldID);
  await setValues(dest, fieldValues, newFieldID);

  return;
}

export async function copyFieldsAndValues({
  src,
  dest,
  users,
  rules,
  results,
}: {
  dest: IOrgData;
  results: any;
  rules: any;
  src: IOrgData;
  users: any;
}): Promise<any> {
  console.log("Copying fields...");
  const fields = await getFields(src);
  const { newFields, errors } = await setFields({ params: dest, fields, users, rules });

  for (const field of newFields) {
    await copyValues({ src, dest, oldFieldID: field.oldID, newFieldID: field.ID });
  }

  console.log(`Copied ${newFields.length} fields`);

  results.fields.errors = errors;
  return newFields;
}
