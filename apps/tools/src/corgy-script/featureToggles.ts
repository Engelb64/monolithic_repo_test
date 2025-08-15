import { FeatureTogglesV2, getCtx, type IContext } from "@core/common";

import type { IOrgData } from "./types";

type IToggles = {
  disabled: string[];
  enabled: string[];
};

function ctxForEnv(env: string): IContext {
  process.env.CID_LOG_LEVEL = "error";
  const ctx = getCtx();
  ctx.env = env;
  return ctx;
}

async function getToggles(params: IOrgData): Promise<IToggles> {
  const { env, orgID } = params;
  if (!orgID) throw new Error("orgID is required to get toggles for an org ");

  const ctx = ctxForEnv(env);

  const global = await FeatureTogglesV2.getGlobal(ctx);
  const forOrg = await FeatureTogglesV2.getCompleteForOrg(orgID, ctx);

  const enabled: string[] = [];
  const disabled: string[] = [];

  for (const gToggle of global) {
    const oToggle = forOrg.find((t) => t.name === gToggle?.name);

    if (oToggle?.enabled && !gToggle?.enabled) {
      enabled.push(oToggle.name);
    } else if (!oToggle?.enabled && gToggle?.enabled && oToggle?.name) {
      disabled.push(oToggle?.name);
    }
  }

  return { enabled, disabled };
}

async function setToggles(params: IOrgData, toggles: IToggles): Promise<any> {
  const { env, orgID } = params;
  const ctx = ctxForEnv(env);

  const { enabled, disabled } = toggles;

  console.log("Setting feature toggles...");

  if (!orgID) throw new Error("orgID is required to disable/enable a toggle for an org ");
  if (enabled.length) {
    console.log(`Enabling ${enabled.length} toggles...`);
    await FeatureTogglesV2.enableToggles(enabled, orgID, ctx);
  }

  if (disabled.length) {
    console.log(`Disabling ${disabled.length} toggles...`);
    await FeatureTogglesV2.disableToggles(disabled, orgID, ctx);
  }

  return { enabled: enabled.length, disabled: disabled.length };
}

export async function copyFeatureToggles(
  src: IOrgData,
  dest: IOrgData,
  results: any,
): Promise<void> {
  const toggles = await getToggles(src);
  const data = await setToggles(dest, toggles);
  results.featureToggles = data;
  return;
}
