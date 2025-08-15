import { readFileSync, writeFileSync } from "fs";
import path from "path";
import type { Axios, AxiosResponse } from "axios";

import type { IExpense } from "@core/center-sdk";

import ApiClient from "./ApiClient";

function getBaseUrl(env: string): string {
  switch (env) {
    case "dev":
      return "https://dev2-api.centercard.com";
    case "stage":
      return "https://stage2-api.centercard.com";
    case "prod":
      return "https://api.centercard.com";
    default:
      throw new Error(`${env} is not a known environment`);
  }
}

const getExpense = async (apiClient: Axios, ID: string, orgID: string) => {
  const response = await apiClient.get<IExpense>(`/expenses/v3.0/${ID}?orgid=${orgID}`);
  return response.data;
};

const rollBackExpense = async (apiClient: Axios, expense: IExpense, orgID: string) => {
  const statusUpdate = { status: "approved" };
  const exportInfoUpdate = {
    exportInfo: {
      errors: [
        "This expense, which was part of a previous export, has been " +
          "unarchived and marked as unsynced by Center Support; it can now be " +
          "re-exported. Remember to clean up any data that was previously " +
          "created for this expense in your ERP.",
      ],
      exportDateTime: new Date().toISOString(),
      status: "error",
    },
  };
  const { splits = [], ID: expenseID } = expense;

  const routes: string[] = [expenseID];

  for (const split of splits) {
    const { ID: splitID } = split;
    routes.push(`${expenseID}/splits/${splitID}`);
  }

  const exportInfoCalls: Promise<AxiosResponse>[] = [];

  for (const route of routes) {
    exportInfoCalls.push(apiClient.put(`/expenses/v3.0/${route}?orgid=${orgID}`, exportInfoUpdate));
  }

  await Promise.all(exportInfoCalls);
  await apiClient.put(`/expenses/v3.0/${expenseID}/status?orgid=${orgID}`, statusUpdate);
};

const validateInput = (data) => {
  if (!data) throw "Missing input.json file";
  const { env, expenseIDs, login, password, orgID } = data;
  const allowedEnvs = new Set(["dev", "stage", "prod"]);
  if (!env || !allowedEnvs.has(env)) throw "Invalid env";
  if (!expenseIDs?.length) throw "Missing expenseIDs";
  if (!login) throw "Missing login";
  if (!password) throw "Missing password";
  if (!orgID) throw "Missing orgID";
};

const main = async () => {
  let input: Record<string, any>;
  try {
    input = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  validateInput(input);
  const { env, expenseIDs, login, password, orgID } = input;

  const baseUrl = getBaseUrl(env);

  const axiosClient = new ApiClient(baseUrl, login, password);
  const apiClient = await axiosClient.getClient();

  const successfullyProcessed: string[] = [];
  const failed: { ID: string; error: unknown }[] = [];

  for await (const ID of expenseIDs) {
    try {
      console.log(`Processing expense ${ID}...`);
      const expense = await getExpense(apiClient, ID, orgID);
      await rollBackExpense(apiClient, expense, orgID);
      successfullyProcessed.push(ID);
      console.log(`Expense ${ID} processed successfully.`);
    } catch (error) {
      console.error(`Failed to process expense ${ID}:`, error);
      failed.push({
        ID,
        error,
      });
    }
  }

  if (failed.length) {
    console.error(`${failed.length} expenses failed to rollback. Details in summary.json file.`);
  } else {
    console.log("All expenses processed successfully.");
  }
  const summary = {
    successfullyProcessed,
    failed,
  };
  writeFileSync("summary.json", JSON.stringify(summary, null, 2));

  console.log("Done");
};

void main();
