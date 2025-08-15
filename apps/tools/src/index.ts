import express from "express";
import { MongoClient } from "mongodb";

import { isValidEmail } from "@core/common";
import { CenterLogger } from "@core/logger";

import packageJSON from "../package.json";
import { copyOrg } from "./corgy-script";
import restoreTransactions from "./corpay-scripts/ACxExpenseTool";
import { ProvisionCards } from "./corpay-scripts/ProvisionCards";
import { syncErpDimension } from "./erp-connectors";
import { compareCountInDBs, deepCompareDBs, findMissingIDsInMongo } from "./expenses";
import { auth } from "./middleware/auth";
import { saveNotesToConfluence } from "./notes";
import {
  fileExists,
  generateTransactions,
  populateTestOrg,
  provisionAllCards,
  publishTransactions,
  setupTestOrg,
  storeTransactions,
  teardownTestOrg,
  TransactionTypes,
} from "./test-orgs";
import { getConfig } from "./utils/config";
import { convertErrorToString, handleError } from "./utils/errorHandler";
import { ToolsJobs, ToolsJobType } from "./utils/ToolsJobs";

const env = process.env.TSID_ENVIRONMENT ?? "stage";

const logger = new CenterLogger(packageJSON.name, packageJSON.version);
logger.set("env", env);
logger.set("service", packageJSON.name);

let mongo: MongoClient;

const connectToMongo = async (): Promise<void> => {
  const config = await getConfig(env, "mongodb", logger);
  const endpoint = env === "prod" ? config.privateEndpoint : config.standardEndpoint;
  mongo = new MongoClient(endpoint);
  await mongo.connect();
};

connectToMongo()
  .then(() => console.log("Mongo connected"))
  // eslint-disable-next-line unicorn/prefer-top-level-await
  .catch((err) => {
    console.error({ error: err });
    throw new Error("Error connecting to Mongo");
  });

const app = express();
app.use(express.json());
app.use(auth);

const jobs = new Map();

function logException(uid: number, ex: any): any {
  jobs.set(uid, ex);
  try {
    const error = JSON.stringify(ex);
    console.log(error);
  } catch {
    // ignore - err not JSON
  }
  return ex;
}

app.post("/erp/:orgID/sync/:dimensionName", async (req, res) => {
  const { orgID, dimensionName } = req.params;
  const uid = Date.now();

  const updateJobStatus = (status) => jobs.set(uid, status);

  updateJobStatus("Processing");
  res.status(200).json(uid);

  try {
    const result = await syncErpDimension({ orgID, dimensionName, logger, updateJobStatus });

    updateJobStatus(result);
  } catch (error) {
    updateJobStatus(convertErrorToString(error));
  }
});

app.post("/notes", async (req, res) => {
  const uid = Date.now();
  try {
    const { user } = res.locals;

    if (!user.roles.includes("CR")) {
      return res.status(403).send("");
    }

    if (!req.body) {
      return res.status(400).send("Body is required");
    }

    const { name } = req.body;

    jobs.set(uid, "Processing");

    res.status(200).json(uid);

    try {
      await saveNotesToConfluence(name);
      jobs.set(uid, "Saved notes to confluence");
    } catch (ex) {
      logException(uid, ex);
    }
  } catch (err) {
    logException(uid, err);
  }
});

app.get("/jobs/:jobID", (req, res) => {
  try {
    const { jobID } = req.params;
    const state = jobs.get(Number.parseInt(jobID));

    res.status(200).json(state);
  } catch (err) {
    handleError(res, err);
  }
});

app.get("/migration/count/:orgID", async (req, res) => {
  const { orgID } = req.params;

  const uid = Date.now();

  jobs.set(uid, "Processing");

  res.status(200).json(uid);

  try {
    const results = await compareCountInDBs({ mongo, orgID, env, logger });
    jobs.set(uid, results);
  } catch (err) {
    jobs.set(uid, JSON.stringify(err));
  }
});

app.get("/migration/missing/:orgID", async (req: any, res) => {
  const { orgID } = req.params;
  const mongoFirst = req.query?.mongoFirst === "true";
  const withDeleted = req.query?.withDeleted === "true";

  const uid = Date.now();

  jobs.set(uid, "Processing");

  res.status(200).json(uid);

  try {
    const results = await findMissingIDsInMongo({
      mongo,
      orgID,
      env,
      logger,
      mongoFirst,
      withDeleted,
    });
    jobs.set(uid, results);
  } catch (err) {
    jobs.set(uid, JSON.stringify(err));
  }
});

app.get("/migration/difference/:orgID", async (req, res) => {
  const { orgID } = req.params;
  const prop = req.query?.prop || null;

  const uid = Date.now();

  jobs.set(uid, "Processing");

  res.status(200).json(uid);

  try {
    const results = await deepCompareDBs({ mongo, orgID, env, logger, prop });
    jobs.set(uid, results);
  } catch (err) {
    jobs.set(uid, JSON.stringify(err));
  }
});

app.post("/test-org", async (req, res) => {
  const slot: string = (req.headers["x-cid-slot"] as string) || "stable";
  const params = {
    name: req.body.name,
    currencyCode: req.body.currencyCode,
    fmEmail: req.body.fmEmail,
    toggles: req.body.toggles,
    userRoles: req.body.userRoles || {
      FM: {
        count: 1,
        withCard: 0,
      },
      SP: {
        count: 3,
        withCard: 2,
      },
    },
  };

  const nameMaxLength = params.name?.startsWith("TEST-") ? 30 : 25;
  if (params.name && params.name.length > nameMaxLength) {
    return res.status(400).json({ message: `Name cannot exceed ${nameMaxLength} symbols.` });
  }

  if (params.currencyCode && params.currencyCode.length !== 3) {
    return res.status(400).json({ message: "currencyCode parameter is invalid." });
  }

  if (!isValidEmail(params.fmEmail)) {
    return res.status(400).json({ message: "please provide correct email address." });
  }

  if (
    params.userRoles &&
    (typeof params.userRoles.FM?.count !== "number" ||
      typeof params.userRoles.FM?.withCard !== "number") &&
    (typeof params.userRoles.SP?.count !== "number" ||
      typeof params.userRoles.SP?.withCard !== "number")
  ) {
    return res.status(400).json({ message: "userRoles parameter is invalid." });
  }

  const configs = {
    generalLedger: "defaults/COA.csv",
    expenseTypes: "defaults/expense-types.csv",
    costcenters: "defaults/costcenters.csv",
    policy: "defaults/policy.json",
  };

  for (const type in configs) {
    if (configs[type] && !(await fileExists(configs[type]))) {
      return res.status(404).json({ message: `${type} config not found - "${configs[type]}"` });
    }
  }

  const toolJobs = new ToolsJobs(env, ToolsJobType.testOrgSetup);
  let orgData, jobID;

  try {
    orgData = await setupTestOrg(params, slot);
    jobID = await toolJobs.startJob({ jobParams: { orgID: orgData.ID, slot, ...params } });
    res.status(200).json({ jobID, ...orgData });
  } catch (e) {
    return (
      res
        // @ts-expect-error TS18046
        .status(e.status || e.statusCode || 500)
        // @ts-expect-error TS18046
        .json({ message: e.message || e.name })
    );
  }

  try {
    await populateTestOrg({ orgID: orgData.ID, configs, userRoles: params.userRoles, slot });

    const totalCards = params.userRoles?.FM?.withCard + params.userRoles?.SP?.withCard;

    if (totalCards > 0) {
      console.log(`Provisioning ${totalCards} cards...`);
      const tokens = await provisionAllCards(orgData.ID, slot).catch(() => null);

      console.log("Cards provisioned", tokens);
    }

    console.log("Job complete");
    await toolJobs.finishJob(jobID, true, {});
    return;
  } catch (e) {
    await toolJobs.finishJob(jobID, false, { error: e });
    return;
  }
});

app.delete("/test-org/:orgID", async (req, res) => {
  const slot: string = (req.headers["x-cid-slot"] as string) || "stable";
  const { orgID } = req.params;
  const toolJobs = new ToolsJobs(env, ToolsJobType.testOrgTearDown);

  const jobID = await toolJobs.startJob({ jobParams: { orgID, slot } });
  res.status(200).json({ jobID, orgID });
  try {
    await teardownTestOrg(orgID, slot);
    await toolJobs.finishJob(jobID, true, {});
    console.log("Job complete");
  } catch (e) {
    await toolJobs.finishJob(jobID, false, { error: e });
    console.error("Error removing test org:", e);
  }
});

app.post("/test-org/:orgID/expenses", async (req, res) => {
  const slot: string = (req.headers["x-cid-slot"] as string) || "stable";
  const { orgID } = req.params;
  const options: any[] = req.body;

  console.log("Creating expenses");

  if (!Array.isArray(options)) {
    return res.status(400).json({
      message: "Unexpected input. Have to be an array or synthetic expense options",
    });
  }

  const validationErrors: string[] = [];
  for (const [i, params] of options.entries()) {
    if (typeof params.number !== "number" || params.number <= 0) {
      validationErrors.push(`options[${i}].number param is invalid, use positive integer`);
    }

    if (!TransactionTypes[params.type]) {
      validationErrors.push(
        `options[${i}].type param is invalid, use one of [AUTHORIZATION, POST, CREDIT, REVERSAL, OOP]`,
      );
    }
  }

  if (validationErrors.length) {
    return res.status(400).json({ message: validationErrors.join("\n") });
  }

  const toolJobs = new ToolsJobs(env, ToolsJobType.createExpenses);
  let jobID, transactions;

  try {
    transactions = await generateTransactions(orgID, options, res.locals.user);
    await storeTransactions(orgID, transactions);

    jobID = await toolJobs.startJob({ jobParams: { orgID, slot, ...options } });
    res.status(200).json({ jobID });
  } catch (e) {
    return (
      res
        // @ts-expect-error TS18046
        .status(e.status || e.statusCode || 500)
        // @ts-expect-error TS18046
        .json({ message: e.message || e.name })
    );
  }

  try {
    await publishTransactions(transactions);
    console.log("Job complete");
    await toolJobs.finishJob(jobID, true, {});
    return;
  } catch (e) {
    await toolJobs.finishJob(jobID, false, { error: e });
    return;
  }
});

app.post("/corpay/restore", async (req, res) => {
  const options = {
    startAt: req.body.startAt || null,
    accountCode: req.body.accountCode || null,
    fixLevel2: req.body.fixLevel2 || false,
    doPosts: req.body.doPosts || false,
    month: req.body.month,
    dayMin: req.body.dayMin,
    dayMax: req.body.dayMax || req.body.dayMin,
    year: req.body.year,
  };

  if (
    typeof options.dayMin !== "number" ||
    typeof options.month !== "number" ||
    typeof options.year !== "number"
  ) {
    return res.status(400).json({ message: "dayMin, month and year params are required" });
  }

  try {
    const toolJobs = new ToolsJobs(env, ToolsJobType.corpayTransactions, true);
    const jobID = await toolJobs.startJob({ jobParams: options });
    res.status(200).json({ jobID, options });
  } catch (e) {
    res
      // @ts-expect-error TS18046
      .status(Number.parseInt(e.statusCode) || Number.parseInt(e.status) || 500)
      // @ts-expect-error TS18046
      .json(e.message || e.name || e);
  }

  await restoreTransactions().catch((err) => console.error(err));
});

app.post("/corpay/provision", async (req, res) => {
  const options: { account: string; id: string } = {
    account: req.body.account,
    id: req.body.id,
  };

  try {
    const toolJobs = new ToolsJobs(env, ToolsJobType.corpayCards, true);
    const jobID = await toolJobs.startJob({ jobParams: options });
    res.status(200).json({ jobID, options });
  } catch (e) {
    handleError(res, e);
  }

  await ProvisionCards.Run().catch((err) => console.error(err));
});

app.post("/copy-org", async (req, res) => {
  const { srcEnv, srcOrgID, srcSlot, destEnv, destSlot, expensesLimit } = req.body;
  const allowedEnvs = ["dev", "stage", "prod"];

  if (!allowedEnvs.includes(srcEnv)) {
    return res.status(400).json({ message: `srcEnv is invalid - ${srcEnv}` });
  }

  if (!allowedEnvs.includes(destEnv)) {
    return res.status(400).json({ message: `destEnv is invalid - ${destEnv}` });
  }

  if (allowedEnvs.indexOf(srcEnv) > allowedEnvs.indexOf(env)) {
    return res.status(403).json({ message: `cannot copy org from ${srcEnv} using ${env} tools` });
  }

  if (allowedEnvs.indexOf(destEnv) > allowedEnvs.indexOf(env)) {
    return res.status(403).json({ message: `cannot copy org to ${destEnv} using ${env} tools` });
  }

  const options = {
    src: {
      env: srcEnv,
      orgID: srcOrgID,
      slot: srcSlot || "stable",
    },
    dest: {
      env: destEnv,
      slot: destSlot || "stable",
    },
    copyExpenses: expensesLimit && expensesLimit > 0,
    expensesLimit,
  };

  const toolJobs = new ToolsJobs(env, ToolsJobType.copyOrg, true);
  let jobID;

  try {
    jobID = await toolJobs.startJob({ jobParams: options });
    const response = {
      jobID,
      options,
      statusCheckUrl: `/tools/v3.0/tool-jobs/${jobID}`,
    };

    res.status(200).json(response);
  } catch (e) {
    handleError(res, e);
  }

  if (jobID) {
    try {
      const results = await copyOrg(options);
      await toolJobs.finishJob(jobID, true, { results });
    } catch (e) {
      await toolJobs.finishJob(jobID, false, {
        // @ts-expect-error TS18046
        error: { name: e.name, message: e.message, stack: e.stack, original: e },
      });
    }
  }
});

app.get("/tool-jobs/:jobID", async (req, res) => {
  try {
    const job = await ToolsJobs.getJobByID(env, req.params.jobID);
    return res.status(200).json(job);
  } catch (e) {
    handleError(res, e);
  }
});

app.delete("/tool-jobs/:jobID", async (req, res) => {
  try {
    await ToolsJobs.cancelJob(env, req.params.jobID);
    return res.status(204).send();
  } catch (e) {
    handleError(res, e);
  }
});

/**
 * This middleware should be the last entry before enabling the server, and exists
 * to catch any requests that were not routed to a handler. In other words, it's
 * a 404 handler.
 */
app.use((err, res) => {
  // Add some duck typing for 404 just in case some other error routed us to
  // this middleware. In a true 404, the "err" looks like a regular request object.
  if (err.url && err.rawHeaders) {
    res.status(404).json("Not found.");
  } else {
    console.error("Unexpected Error", { error: err });
    res.status(500).json("Server error.");
  }
});

app.listen(8080);
