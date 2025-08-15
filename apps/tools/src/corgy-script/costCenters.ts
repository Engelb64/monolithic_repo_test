import { S3 } from "aws-sdk";

import { Utils } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

const service = "costcenters";

async function getCostCenters(params: IOrgData): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  return await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: { query: { orgid: orgID, limit: -1 } },
  });
}

function replaceQuotes(str: string): string {
  return str ? str.replace(new RegExp('"', "g"), "'") : "";
}

async function setCostCenters(params: IOrgData, costCenters: any[]): Promise<void> {
  console.log("Copying costcenters...");
  const { orgID, env, slot } = params;
  const s3 = new S3({ region: "us-west-2" });
  const invoker = new Invoker(service, slot || "stable", env);
  const rootCC = costCenters.find((cc) => !cc.parentID);
  let data = "name,parent,externalid\n";

  for (const cc of costCenters) {
    if (!cc.ID === rootCC.ID) {
      continue;
    }

    let parent = costCenters.find((i) => i.ID === cc.parentID);
    if (!parent) {
      parent = rootCC;
    }

    data += `"${replaceQuotes(cc.name)}","${replaceQuotes(parent.name)}","${replaceQuotes(
      cc.externalID,
    )}"\n`;
  }

  const rootCCParams = {
    query: { orgid: orgID },
    body: { name: rootCC.name },
  };

  await invoker.send("POST", "/v3.0", rootCCParams);

  const bucket = "test-orgs-bucket";
  const key = `orgdata/${orgID}/costcenters.csv`;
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
    body: {
      bucket,
      fileName: key,
    },
  };
  await invoker.send("PUT", "/v3.0/import", requestParams);
  console.log(`Copied ${costCenters.length} costcenters...`);

  return;
}

async function getCostCentersMappings(src: IOrgData, dest: IOrgData): Promise<any> {
  const srcCCs: any = await getCostCenters(src);
  const destCCs: any = await getCostCenters(dest);

  const mappings: any = {};

  for (const destCC of destCCs) {
    const oldCC = srcCCs.find((i) => replaceQuotes(i.name) === replaceQuotes(destCC.name));
    if (oldCC) {
      mappings[oldCC.ID] = destCC.ID;
    }
  }

  return mappings;
}

export async function copyCostCenters(src: IOrgData, dest: IOrgData): Promise<any> {
  const costCenters = await getCostCenters(src);
  await setCostCenters(dest, costCenters);

  await Utils.wait(30000);
  return await getCostCentersMappings(src, dest);
}
