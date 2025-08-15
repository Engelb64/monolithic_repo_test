import { Utils } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

const service = "generalledger";

async function getGLAccounts(params: IOrgData): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);

  const result: any = await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: {
      query: { orgid: orgID, limit: -1 },
    },
  });
  return result.items || [];
}

async function setGLAccounts(params: IOrgData, data: any[]): Promise<void> {
  console.log("Copying general ledger accounts...");
  const { orgID, env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  const list = data.map((gl) => ({ name: gl.name, code: gl.code, externalID: gl.ID }));

  while (list.length) {
    const batch = list.splice(0, 20);
    const requestParams = {
      query: { orgid: orgID },
      body: {
        glAccounts: batch,
      },
    };
    await invoker.send("POST", "/v3.0/bulkcreate", requestParams);
    await Utils.wait(500);
  }

  console.log(`Copied ${data.length} general ledger accounts`);

  return;
}

async function getGLCodeMappings(src: IOrgData, dest: IOrgData): Promise<any> {
  const srcInvoker = new Invoker("generalledger", src.slot || "stable", src.env);
  const destInvoker = new Invoker("generalledger", dest.slot || "stable", dest.env);

  const srcGLs: any = await srcInvoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: {
      query: { orgid: src.orgID, limit: -1 },
    },
  });
  const destGLs: any = await destInvoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: {
      query: { orgid: dest.orgID, limit: -1 },
    },
  });

  const mappings: any = {};

  for (const destGL of destGLs.items) {
    const oldGL = srcGLs.items.find((i) => i.name === destGL.name);
    if (oldGL) {
      mappings[oldGL.ID] = destGL.ID;
    }
  }

  return mappings;
}

export async function copyGLAccounts(src: IOrgData, dest: IOrgData): Promise<any> {
  const glAccounts = await getGLAccounts(src);
  await setGLAccounts(dest, glAccounts);

  await Utils.wait(10000);
  return await getGLCodeMappings(src, dest);
}
