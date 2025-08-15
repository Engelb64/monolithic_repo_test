import { Utils } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

async function getExpenseTypes(params: IOrgData): Promise<any[]> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("expenses", slot || "stable", env);

  const result = (await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0/expensetypes",
    params: {
      query: { orgid: orgID, limit: -1 },
    },
  })) as any;
  return result || [];
}

async function setExpenseTypes(params: IOrgData, types: any[], glMappings: any): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("expenses", slot || "stable", env);
  const expenseTypeMap = {};
  const expTypeNames: any = {};
  const expTypeExtIDs: any = {};
  for (const type of types) {
    let typeName = type.name;
    let extID = type.externalID;

    if (expTypeNames[typeName]) {
      typeName = `${typeName} (copy ${expTypeNames[typeName]})`;
      expTypeNames[typeName]++;
    } else {
      expTypeNames[typeName] = 1;
    }

    if (extID) {
      if (expTypeExtIDs[extID]) {
        extID = `${extID}-cpy-${expTypeExtIDs[extID]}`;
        expTypeExtIDs[extID]++;
      } else {
        expTypeExtIDs[extID] = 1;
      }
    }

    const body: any = {
      externalID: extID,
      name: typeName,
      group: type.group,
      mccs: type.mccs,
    };

    if (type.glCode?.ID) {
      body.glCodeID = glMappings[type.glCode.ID];
    }

    const requestParams = {
      query: { orgid: orgID },
      body,
    };

    const result = (await invoker.send("POST", "/v3.0/expensetypes", requestParams)) as any;
    expenseTypeMap[type.name] = result.ID;
    await Utils.wait(100);
  }

  return expenseTypeMap;
}

export async function copyExpenseTypes(
  src: IOrgData,
  dest: IOrgData,
  glMappings: any,
): Promise<any> {
  console.log("Copying expense types...");
  const srcTypes = await getExpenseTypes(src);
  const expenseTypeMap = await setExpenseTypes(dest, srcTypes, glMappings);
  console.log(`Copied ${srcTypes.length} expense types`);

  return expenseTypeMap;
}
