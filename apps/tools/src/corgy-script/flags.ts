import { Utils } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IFlag, IOrgData, IPolicy } from "./types";

async function getFlags(params: IOrgData): Promise<IFlag[]> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("flags", slot || "stable", env);

  const result = (await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: {
      query: { orgid: orgID, limit: 1000 },
    },
  })) as any;
  const flags = result.items || [];
  return flags;
}

async function getPolicies(params: IOrgData): Promise<IPolicy[]> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("expenses", slot || "stable", env);

  try {
    const result = (await invoker.sendWithRetry({
      method: "GET",
      resourcePath: "/v3.0/policies",
      params: {
        query: { orgid: orgID },
      },
    })) as IPolicy[];
    return result;
  } catch (e) {
    if (e === "Not found. Policies were not found") {
      return [];
    } else {
      throw e;
    }
  }
}

async function setFlags(params: IOrgData, flags: IFlag[]): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("flags", slot || "stable", env);
  const flagTitles = {};
  const errors: any = [];

  for (const flag of flags) {
    let newTitle = flag.title;
    if (flagTitles[newTitle]) {
      newTitle = `${newTitle} (copy ${flagTitles[newTitle]})`;
      flagTitles[newTitle]++;
    } else {
      flagTitles[newTitle] = 1;
    }

    const requestParams = {
      query: { orgid: orgID },
      body: {
        title: newTitle,
        description: flag.description,
        type: flag.type,
        groupName: flag.group.name,
        groupType: flag.group.type,
      },
    };

    try {
      await invoker.send("POST", "/v3.0", requestParams);
    } catch (e) {
      errors.push({
        originalID: flag.ID,
        description: flag.description,
        // @ts-expect-error TS18046
        cause: e.message || e.name || e,
      });

      console.log(`Could not create flag ${newTitle}, error:`, e);
    }
  }

  return errors;
}

async function setPolicies(params: IOrgData, policies: IPolicy[], flags: any): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("expenses", slot || "stable", env);
  const errors: any = [];

  for (const policy of policies) {
    let policyAsString = JSON.stringify(policy);

    for (const oldFlagID in flags) {
      const newFlagID = flags[oldFlagID];
      policyAsString = policyAsString.replace(new RegExp(oldFlagID, "g"), newFlagID);
    }

    const newPolicy = JSON.parse(policyAsString);
    newPolicy.orgID = orgID;
    delete newPolicy.ID;

    const requestParams = {
      query: { orgid: orgID },
      body: newPolicy,
    };

    try {
      await invoker.send("POST", "/v3.0/policies", requestParams);
    } catch (e) {
      errors.push({
        originalID: policy.ID,
        name: policy.name,
        // @ts-expect-error TS18046
        cause: e.message || e.name || e,
      });

      console.log(`Could not create flag ${newPolicy.name}, error:`, e);
    }
  }

  return errors;
}

export async function copyFlagsAndPolicies(
  src: IOrgData,
  dest: IOrgData,
  results: any,
): Promise<any> {
  console.log("Copying flags and policies...");

  const srcFlags = await getFlags(src);
  const flagErrors = await setFlags(dest, srcFlags);
  await Utils.wait(5000);

  const newFlags = await getFlags(dest);
  const flagMapping = {};

  for (const newFlag of newFlags) {
    const oldFlag = srcFlags.find((i) => i.title === newFlag.title);
    if (oldFlag) {
      flagMapping[oldFlag.ID] = newFlag.ID;
    }
  }

  const policies = await getPolicies(src);
  const policyErrors = await setPolicies(dest, policies, flagMapping);
  console.log(`Copied ${newFlags.length} flags and ${policies.length} policies`);

  results.policies.errors = policyErrors;
  results.flags.errors = flagErrors;
  return flagMapping;
}
