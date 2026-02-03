import { Env, type IConfig, type IConfigs } from "../interfaces/Config";
import type { IContext } from "../interfaces/Types";
import * as AWSUtils from "./AWSUtils";
import { CIDError } from "./Errors";

/*
 * Here is a record of old/deleted account IDs so devs can find them here while
 * grepping for hard-coded values elsewhere in the code.
 *
 * - 185531107109: old dev
 * - 662186375892: old staging
 * - 450425950809: old test
 * - 594264067293: mcpp dev / CAT team
 * - 378532585513: cid data warehouse
 * - 959370504513: opensdk
 */

/**
 * A semi-generic type to represent possible values returned by Config.get and
 * IContext.queryConfig. Some existing configs can be other types (e.g. emails
 * service "domains to ignore" is a string[]) but try to ensure that any configs
 * conform to this shape.
 *
 * TODO: Replace `any` with `unknown` (along with the dozens of type errors that will cause).
 */
export type ConfigRecord = Record<string, any>;

export type ConfigData<T = ConfigRecord> = {
  global: T;
  slot: T;
};

type ConfigDBRecord<T = ConfigRecord> = {
  Item: {
    data: {
      [slotName: string]: T;
      global: T;
    };
    name: string;
  };
  TableName: string;
};

const _config: IConfigs = {
  dev: {
    region: "us-west-2",
    buckets: {
      badFirmware: "tsid-dev-bad-device-update-bucket-a687866b-e6a9-430b-82ca-31",
      budgetSnapshots: "tsid-dev-budgets-snapshots-bucket-b74d8f64-19b7-4504-8898",
      cards: "tsid-dev-cards-bucket-4a8c0750-36f5-44bc-bfa6-b925c864d648",
      config: "cid-dev-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4",
      deviceAssets: "tsid-dev-device-assets-bucket-2b2d013f-bb54-4d8f-bcea-67914c1",
      deviceInfo: "cid-dev-device-info-bucket-68e98a45-5dbf-4c8c-9052",
      deviceUploads: "tsid-dev-device-uploads-bucket-7d81258a-71ed-45b3-a9b8-31d9",
      firmware: "tsid-dev-firmware-bucket-90d4b866-00d7-4c38-aab2-7eb27776cf5d",
      mcc: "cid-dev-mcc-bucket-759bd812-97b4-4694-9846-0e954e583bde",
      mobileLogs: "tsid-dev-mobile-logs-bucket-6e941633-4fe2-4f5f-9730-4bd157",
      outbox: "tsid-dev-outbox-bucket-8cc8d564-1cd3-4381-bb55-959a6995d3d4",
      processing: "tsid-dev-proc-bucket-8674d6ad-ec24-443b-aac0-b013c856086c",
      profiles: "tsid-dev-userinfo-bucket-a2928a80-285a-4d29-ab0f-7ff12723f1c2",
      receipts: "tsid-dev-receipts-bucket-96ff5f27-6209-4d47-86f2-1be95726347a",
      sent: "tsid-dev-sent-bucket-5c31f6c2-1dae-4f82-afa2-c3e85fb59b4d",
      sharedAssets: "tsid-dev-shared-assets-bucket-41f05c9c-b4da-41f7-a42c-3bc9c3c",
      tsmGateway: "tsid-dev-tsm-gateway-bucket-d8f4bf9d-3649-4f4e-b044-641bedc41",
      deviceMfg: "cid-dev-device-mfg-bucket-bf1e20a3-31b7-4e19-8958-c502faec23a5",
      reports: "cid-dev-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5",
      statements: "cid-credit-statements",
      comdataVerification: "comdata-verification",
      emails: "cid-dev-cs-emails-a7078089-c4d3-4d38-94e2-47abf58cac24",
    },
    platformARNs: {
      airplus: "arn:aws:sns:us-west-2:563373298995:app/APNS/Airplus",
      android: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase",
      androidStage: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Stage",
      androidDev: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Dev",
      ios: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS",
      iosStage: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_STAGE",
      iosDev: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_DEV",
    },
    queues: {
      jobIn:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-dev-job-in-queue-v3-e427e-8942-4485-b9cd",
      importer:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-dev-importer-queue-v3-e427e-8942-4485-b9cd",
      globalPolicyRun:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-dev-global-policy-run-queue-v3-e427e-8942-4485-b9cd",
      cardsSync:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-dev-cards-sync-queue-e68013cb-0a4e-4024-82c9-3f2aa0ad0513",
    },
    tables: {
      accounts: "Accounts",
      allowances: "Allowances",
      budgets: "Budgets",
      budgetYears: "BudgetYears",
      costCenters: "CostCenters",
      costCenterUserMap: "CostCenterUserMap",
      i2cNotifications: "i2cNotifications",
      notifications: "Notifications",
      organizations: "Organizations",
      processorGatewayCorrelation: "ProcessorGatewayCorrelation",
      transactions: "Transactions",
      users: "Users",
      masterfundingaccount: "MasterFundingAccount",
      bankaccounts: "BankAccounts",
    },
    uris: {
      baseV1: "https://dev-api.centercard.com/v1.0",
      baseV2: "https://dev-api.centercard.com/v2.0",
      cardService: "http://internal-dev-card-service-459615256.us-west-2.elb.amazonaws.com:80",
      deviceAssets: "https://dev-api.centercard.com/v1.0/assets/device",
      processorGateway: "dev-i2c.centercard.com",
      sharedAssets: "https://dev-api.centercard.com/v1.0/assets/shared",
      stormpathAccounts: "https://api.stormpath.com/v1/accounts/",
    },
    cognitoUserPools: {
      mainUserPoolID: "us-west-2_FGcrwUhB9",
      clientID: "35qtq9m240csqa1im1b3tbil38",
    },
    stepFunctions: {
      expensesBulkActionsArn:
        "arn:aws:states:us-west-2:563373298995:stateMachine:expenses-bulkActionStateMachine_dev",
      expensesBulkActionsExecutionArn:
        "arn:aws:states:us-west-2:563373298995:execution:expenses-bulkActionStateMachine_dev",
    },
    lambdas: {
      updateExpenseLambdaArn: "arn:aws:lambda:us-west-2:563373298995:function:expenses-v3-0-dev",
      unlockExpenseSemaphoreLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-semaphoreUpdate_dev",
      updateExpenseBulkActionInfoLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-bulkActionInfoUpdate_dev",
    },
  },
  stage: {
    region: "us-west-2",
    buckets: {
      badFirmware: "tsid-stage-bad-device-update-bucket-a687866b-e6a9-430b-82ca-31",
      budgetSnapshots: "tsid-stage-budgets-snapshots-bucket-b74d8f64-19b7-4504-8898",
      cards: "tsid-stage-cards-bucket-4a8c0750-36f5-44bc-bfa6-b925c864d648",
      config: "cid-stage-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4",
      deviceAssets: "tsid-stage-device-assets-bucket-2b2d013f-bb54-4d8f-bcea-67914c1",
      deviceInfo: "cid-stage-device-info-bucket-68e98a45-5dbf-4c8c-9052",
      deviceUploads: "tsid-stage-device-uploads-bucket-7d81258a-71ed-45b3-a9b8-31d9",
      firmware: "tsid-stage-firmware-bucket-90d4b866-00d7-4c38-aab2-7eb27776cf5d",
      mcc: "cid-stage-mcc-bucket-759bd812-97b4-4694-9846-0e954e583bde",
      mobileLogs: "tsid-stage-mobile-logs-bucket-6e941633-4fe2-4f5f-9730-4bd157",
      outbox: "tsid-stage-outbox-bucket-8cc8d564-1cd3-4381-bb55-959a6995d3d4",
      processing: "tsid-stage-proc-bucket-8674d6ad-ec24-443b-aac0-b013c856086c",
      profiles: "tsid-stage-userinfo-bucket-a2928a80-285a-4d29-ab0f-7ff12723f1c2",
      receipts: "tsid-stage-receipts-bucket-96ff5f27-6209-4d47-86f2-1be95726347a",
      sent: "tsid-stage-sent-bucket-5c31f6c2-1dae-4f82-afa2-c3e85fb59b4d",
      sharedAssets: "tsid-stage-shared-assets-bucket-41f05c9c-b4da-41f7-a42c-3bc9c3c",
      tsmGateway: "tsid-stage-tsm-gateway-bucket-d8f4bf9d-3649-4f4e-b044-641bedc41",
      reports: "cid-stage-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5",
      statements: "cid-credit-statements",
      comdataVerification: "comdata-verification",
      emails: "cid-stage-cs-emails-a7078089-c4d3-4d38-94e2-47abf58cac24",
    },
    platformARNs: {
      airplus: "arn:aws:sns:us-west-2:563373298995:app/APNS/Airplus",
      android: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase",
      androidStage: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Stage",
      androidDev: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Dev",
      ios: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS",
      iosStage: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_STAGE",
      iosDev: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_DEV",
    },
    queues: {
      jobIn:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-stage-job-in-queue-v3-e427e-8942-4485-b9cd",
      importer:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-stage-importer-queue-v3-e427e-8942-4485-b9cd",
      globalPolicyRun:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-stage-global-policy-run-queue-v3-e427e-8942-4485-b9cd",
      cardsSync:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-stage-cards-sync-queue-e68013cb-0a4e-4024-82c9-3f2aa0ad0513",
    },
    tables: {
      accounts: "Accounts",
      allowances: "Allowances",
      budgets: "Budgets",
      budgetYears: "BudgetYears",
      costCenters: "CostCenters",
      costCenterUserMap: "CostCenterUserMap",
      i2cNotifications: "i2cNotifications",
      notifications: "Notifications",
      organizations: "Organizations",
      processorGatewayCorrelation: "ProcessorGatewayCorrelation",
      transactions: "Transactions",
      users: "Users",
      masterfundingaccount: "MasterFundingAccount",
      bankaccounts: "BankAccounts",
    },
    uris: {
      baseV1: "https://stage-api.centercard.com/v1.0",
      baseV2: "https://stage-api.centercard.com/v2.0",
      cardService: "http://internal-stage-cardservice-229144834.us-west-2.elb.amazonaws.com",
      deviceAssets: "https://stage-api.centercard.com/v1.0/assets/device",
      processorGateway: "stage-i2c.centercard.com",
      sharedAssets: "https://stage-api.centercard.com/v1.0/assets/shared",
      stormpathAccounts: "https://api.stormpath.com/v1/accounts/",
    },
    cognitoUserPools: {
      mainUserPoolID: "us-west-2_07CLtfkam",
      clientID: "2t8g4ammh0p1rblggaf3m90kt0",
    },
    stepFunctions: {
      expensesBulkActionsArn:
        "arn:aws:states:us-west-2:563373298995:stateMachine:expenses-bulkActionStateMachine_stage",
      expensesBulkActionsExecutionArn:
        "arn:aws:states:us-west-2:563373298995:execution:expenses-bulkActionStateMachine_stage",
    },
    lambdas: {
      updateExpenseLambdaArn: "arn:aws:lambda:us-west-2:563373298995:function:expenses-v3-0-stage",
      unlockExpenseSemaphoreLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-semaphoreUpdate_stage",
      updateExpenseBulkActionInfoLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-bulkActionInfoUpdate_stage",
    },
  },
  prod: {
    region: "us-west-2",
    buckets: {
      badFirmware: "tsid-prod-bad-device-update-bucket-a687866b-e6a9-430b-82ca-31",
      budgetSnapshots: "tsid-prod-budgets-snapshots-bucket-b74d8f64-19b7-4504-8898",
      cards: "tsid-prod-cards-bucket-4a8c0750-36f5-44bc-bfa6-b925c864d648",
      config: "tsid-prod-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4",
      deviceAssets: "tsid-prod-device-assets-bucket-2b2d013f-bb54-4d8f-bcea-67914c1",
      deviceInfo: "cid-prod-device-info-bucket-68e98a45-5dbf-4c8c-9052",
      deviceUploads: "tsid-prod-device-uploads-bucket-7d81258a-71ed-45b3-a9b8-31d9",
      firmware: "tsid-prod-firmware-bucket-90d4b866-00d7-4c38-aab2-7eb27776cf5d",
      mcc: "cid-prod-mcc-bucket-759bd812-97b4-4694-9846-0e954e583bde",
      mobileLogs: "tsid-prod-mobile-logs-bucket-6e941633-4fe2-4f5f-9730-4bd157",
      processing: "tsid-prod-proc-bucket-8674d6ad-ec24-443b-aac0-b013c856086c",
      outbox: "tsid-prod-outbox-bucket-8cc8d564-1cd3-4381-bb55-959a6995d3d4",
      profiles: "tsid-prod-userinfo-bucket-a2928a80-285a-4d29-ab0f-7ff12723f1c2",
      receipts: "tsid-prod-receipts-bucket-96ff5f27-6209-4d47-86f2-1be95726347a",
      sent: "tsid-prod-sent-bucket-5c31f6c2-1dae-4f82-afa2-c3e85fb59b4d",
      sharedAssets: "tsid-prod-shared-assets-bucket-41f05c9c-b4da-41f7-a42c-3bc9c3c",
      tsmGateway: "tsid-prod-tsm-gateway-bucket-d8f4bf9d-3649-4f4e-b044-641bedc41",
      deviceMfg: "cid-dev-device-mfg-bucket-bf1e20a3-31b7-4e19-8958-c502faec23a5",
      reports: "cid-prod-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5",
      statements: "cid-credit-statements",
      comdataVerification: "comdata-verification",
      emails: "cid-prod-cs-emails-a7078089-c4d3-4d38-94e2-47abf58cac24",
    },
    platformARNs: {
      airplus: "arn:aws:sns:us-west-2:563373298995:app/APNS/Airplus",
      android: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase",
      androidStage: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Stage",
      androidDev: "arn:aws:sns:us-west-2:563373298995:app/GCM/Firebase_Dev",
      ios: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS",
      iosStage: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_STAGE",
      iosDev: "arn:aws:sns:us-west-2:563373298995:app/APNS/APNS_DEV",
    },
    queues: {
      jobIn:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-job-in-queue-v3-e427e-8942-4485-b9cd",
      importer:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-importer-queue-v3-e427e-8942-4485-b9cd",
      globalPolicyRun:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-global-policy-run-queue-v3-e427e-8942-4485-b9cd",
      cardsSync:
        "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-cards-sync-queue-e68013cb-0a4e-4024-82c9-3f2aa0ad0513",
    },
    tables: {
      accounts: "Accounts",
      allowances: "Allowances",
      budgets: "Budgets",
      budgetYears: "BudgetYears",
      costCenters: "CostCenters",
      costCenterUserMap: "CostCenterUserMap",
      i2cNotifications: "i2cNotifications",
      notifications: "Notifications",
      processorGatewayCorrelation: "ProcessorGatewayCorrelation",
      organizations: "Organizations",
      transactions: "Transactions",
      users: "Users",
      masterfundingaccount: "MasterFundingAccount",
      bankaccounts: "BankAccounts",
    },
    uris: {
      baseV1: "https://api.centercard.com/v1.0",
      baseV2: "https://api.centercard.com/v2.0",
      cardService: "http://internal-prod-cardservice-1227690576.us-west-2.elb.amazonaws.com",
      deviceAssets: "https://api.centercard.com/v1.0/assets/device",
      processorGateway: "i2c.centercard.com",
      sharedAssets: "https://api.centercard.com/v1.0/assets/shared",
      stormpathAccounts: "https://api.stormpath.com/v1/accounts/",
    },
    cognitoUserPools: {
      mainUserPoolID: "us-west-2_7EjOrIcvm",
      clientID: "34sv75tklln5uc4e5lq8qakpnp",
    },
    stepFunctions: {
      expensesBulkActionsArn:
        "arn:aws:states:us-west-2:563373298995:stateMachine:expenses-bulkActionStateMachine_prod",
      expensesBulkActionsExecutionArn:
        "arn:aws:states:us-west-2:563373298995:execution:expenses-bulkActionStateMachine_prod",
    },
    lambdas: {
      updateExpenseLambdaArn: "arn:aws:lambda:us-west-2:563373298995:function:expenses-v3-0-prod",
      unlockExpenseSemaphoreLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-semaphoreUpdate_prod",
      updateExpenseBulkActionInfoLambdaArn:
        "arn:aws:lambda:us-west-2:563373298995:function:expenses-bulkActionInfoUpdate_prod",
    },
  },
};

export function loadConfig(environment?: string | Env): IConfig {
  const env = (environment ?? process.env.TSID_ENVIRONMENT ?? Env.dev).toLowerCase() as Env;

  if (!Object.prototype.hasOwnProperty.call(_config, env)) {
    throw new CIDError(
      `Configuration could not be loaded because ${env} is not a valid environment.`,
    );
  }

  const temp = JSON.parse(JSON.stringify(_config[env])) as IConfig;
  temp.env = env;
  return temp;
}

export default class Config {
  /** @deprecated Use Mocks.getMockContext to mock ctx.queryConfig and completely bypass the Config class. */
  private static mocks: Record<string, object> = {};

  /**
   * Note: Certain invocations of test API calls will result in a new context being created through
   * MicroService#createCIDContext instead of reusing the tests' provided context object.
   * Until we standardize a way to bypass that, we still need to mock keys out here.
   *
   * @deprecated Do not call directly. Use Mocks.getMockContext to mock ctx.queryConfig which will call this as needed..
   */
  public static mockKey(ctx: IContext, key: string, data: object): void {
    if (!ctx.params?.IsUnitTest && !ctx.params?.IsIntegrationTest) {
      throw new CIDError(`Cannot mock Config key ${key} outside of a test environment`);
    }
    Config.mocks[key] = data;
  }

  private static async writeToDB(
    ctx: IContext,
    name: string,
    data: ConfigDBRecord["Item"]["data"],
  ): Promise<void> {
    const params: ConfigDBRecord = {
      TableName: `Config_${ctx.env}`,
      Item: {
        name,
        data,
      },
    };

    if (ctx.params?.dbClient) {
      await ctx.params.dbClient.write({ tableName: "Config", itemToPut: params.Item });
    } else {
      if (ctx.params?.IsUnitTest) {
        throw new CIDError(
          "Cannot write config to dynamoDB in a unit test. Use a mock config or ctx.params.dbClient!",
        );
      }
      const db = AWSUtils.createDynamoDB();
      await db.put(params).promise();
    }
  }

  private static async getFromDB<T = ConfigRecord>(
    ctx: IContext,
    name: string,
  ): Promise<ConfigDBRecord<T>["Item"]["data"]> {
    const tableName = `Config_${ctx.env}`;
    const params = {
      Key: { name },
      TableName: tableName,
    };

    let result: ConfigDBRecord<T>["Item"]["data"];

    if (ctx.params?.dbClient) {
      // The type is `cid-dynamodb#IDBClient` but that's a circular reference.
      const configData = (await ctx.params.dbClient.get(
        "Config",
        params.Key,
      )) as ConfigDBRecord<T>["Item"];
      result = configData?.data;
    } else {
      if (ctx.params?.IsUnitTest) {
        throw new CIDError(
          "Cannot load config from dynamoDB in a unit test. Use a mock config or ctx.params.dbClient!",
        );
      }
      const db = AWSUtils.createDynamoDB();
      const configData = (await db.get(params).promise()) as unknown as ConfigDBRecord<T>;
      result = configData?.Item?.data;
    }

    if (!result) {
      throw new Error(`Cannot get config "${name}" from table "${tableName}"`);
    }

    return result;
  }

  /**
   * Please do not call this method directly, and instead use IContext.queryConfig(), which can
   * more easily be wrapped/mocked for tests.
   */
  public static async get<T = ConfigRecord>(ctx: IContext, key: NonNullable<string>): Promise<T> {
    if (!ctx?.env) {
      throw new CIDError("Config.get called with blank ctx.env!");
    }

    if (!key) {
      // Ideally, we should throw an error for an empty key passed in, but we should support the legacy
      // behavior of returning "null" until we're sure all code has been updated to account for it.
      ctx.logger?.error("Config.get should not be called with an empty key");
      return undefined as unknown as T;
    }

    const cleanKey = key.endsWith(".json") ? key.slice(0, -5) : key;

    // If this key has been mocked, return the mock data.
    if (Config.mocks[cleanKey]) {
      return structuredClone(Config.mocks[cleanKey]) as T;
    } else if (ctx.params?.IsUnitTest) {
      throw new CIDError(`Attempt to load un-mocked config key "${cleanKey}" in unit test`);
    }

    const data = await Config.getFromDB<T>(ctx, cleanKey);

    let slotConfig = {} as T;
    if (ctx.alias && ctx.alias != "stable" && ctx.alias != "$LATEST") {
      slotConfig = data[ctx.alias] || ({} as T);
    }

    const globalConfig = data.global || ({} as T);

    // Project the slot data into global, and return the resulting merged object.
    return Object.assign(globalConfig as object, slotConfig) as T;
  }

  /**
   * Be very careful with this.
   */
  public static async put(params: {
    ctx: IContext;
    data: ConfigRecord;
    key: NonNullable<string>;
    slot?: string; // defaults to global
  }): Promise<void> {
    const { ctx, key, data, slot } = params;

    if (!ctx?.env) {
      throw new CIDError("Config.put called with blank ctx.env!");
    }
    if (!key) {
      throw new CIDError("Config.put should not be called with an empty key");
    }

    const cleanKey = key.endsWith(".json") ? key.slice(0, -5) : key;

    if (ctx.params?.IsUnitTest) {
      Config.mockKey(ctx, cleanKey, data);
      return;
    }

    const configData = await Config.getFromDB(ctx, cleanKey);
    if (slot) {
      configData[slot] = data;
    } else {
      configData.global = data;
    }

    await Config.writeToDB(ctx, cleanKey, configData);
  }
}
