import { Invoker } from "../utils/Invoker";
import type { IOrganization, IOrgData } from "./types";

const service = "organizations";

async function createCardProgram(env: string, slot: string, orgID: string): Promise<void> {
  const invoker = new Invoker(service, slot || "stable", env);
  const subID = orgID.slice(0, 8);
  const requestPrarams = {
    body: {
      programID: "Comdata Credit",
      comdataID: {
        accountCode: `TEST-AC-${subID}`,
        customerID: `TEST-CI-${subID}`,
      },
    },
    path: {
      organizationID: orgID,
    },
  };

  await invoker.send("POST", "/v3.0/{organizationID}/cardprograms", requestPrarams);

  return;
}

export async function getOrgByID(params: IOrgData): Promise<IOrganization> {
  console.log(`Getting org ${params.orgID}`);
  const { env, orgID, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  return (await invoker.send("GET", "/v3.0/{organizationID}/private", {
    path: { organizationID: orgID },
  })) as IOrganization;
}

export async function createTestOrg(
  params: IOrgData,
  sourceOrg: IOrganization,
): Promise<IOrganization> {
  console.log(`Copying org ${sourceOrg.name} (${sourceOrg.ID}) to ${params.env} environment...`);

  const { env, slot } = params;
  const invoker = new Invoker(service, slot || "stable", env);
  const newName = sourceOrg.name.length <= 20 ? sourceOrg.name : sourceOrg.name.slice(0, 20);
  const body = {
    name: `CPY-${newName}-${Date.now().toString(36).slice(3)}`,
    currencyCode: sourceOrg.currencyCode,
    timezone: sourceOrg.timeZone,
    verified: true,
    shippingAddress: sourceOrg.shippingAddress,
    sandbox: true,
  };

  const response = (await invoker.send("POST", "/v3.0", { body })) as { ID: string };
  const organizationID: string = response.ID;

  const newOrg = (await invoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0/{organizationID}/private",
    params: {
      path: { organizationID },
    },
  })) as IOrganization;

  console.log(
    `New org ${newOrg.name} (${newOrg.ID}) is created in ${env} environment. Adding cardProgram...`,
  );

  await createCardProgram(env, slot || "stable", organizationID);

  return newOrg;
}
