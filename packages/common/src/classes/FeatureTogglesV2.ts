import _ from "lodash";
import { gte } from "semver";

import type { IContext, User } from "..";
import type {
  IFeatureToggleDBItem,
  IFeatureToggles,
  IFeatureTogglesForEntityFull,
  IFeatureTogglesFull,
  IScopedFeatureToggle,
  IToggleClientVersions,
} from "../interfaces/FeatureTogglesV2";
import * as AWSUtils from "./AWSUtils";

export class FeatureTogglesV2 {
  static TABLE = "FeatureToggles";
  static _dbInstance: any = null;

  static getDBInstance(ctx: IContext) {
    if (!FeatureTogglesV2._dbInstance) {
      FeatureTogglesV2._dbInstance = AWSUtils.createDynamoDB(ctx);
    }

    return FeatureTogglesV2._dbInstance;
  }

  private static async getForEntity(
    ctx: IContext,
    entityID?: string,
    secondaryID?: string,
  ): Promise<IFeatureTogglesForEntityFull> {
    const tableName = FeatureTogglesV2.getTableName(ctx);
    const db = FeatureTogglesV2.getDBInstance(ctx);
    const params: any = {
      RequestItems: {
        [tableName]: {
          Keys: [{ entityID: "global" }],
        },
      },
    };

    if (entityID) {
      params.RequestItems[tableName].Keys.push({ entityID });
    }

    if (secondaryID) {
      params.RequestItems[tableName].Keys.push({ entityID: secondaryID });
    }

    ctx.logger.verbose(`Getting feature toggles for entity "${entityID || "global"}"...`);

    const responses = await db
      .batchGet(params)
      .promise()
      .then((data: any) => data.Responses?.[tableName]);

    ctx.logger.verbose(`Complete feature toggles for ${entityID || "global"}`, responses);

    const result: IFeatureTogglesForEntityFull = {
      global: {
        toggles: {},
        minClientVersions: {},
      },
    };

    for (const response of responses) {
      _.set(result, [response.entityID, "toggles"], response.data);
      _.set(result, [response.entityID, "minClientVersions"], response.minClientVersions);
    }

    return result;
  }

  private static mergeToggles(
    global: IFeatureToggles,
    primary?: IFeatureToggles,
    secondary?: IFeatureToggles,
  ): IFeatureToggles {
    const all: any = {};

    if (!primary && !secondary) {
      return global;
    }

    _.forEach(global, (enabled: boolean, name: string) => {
      if (secondary?.[name] !== undefined) {
        all[name] = secondary[name];
      } else if (primary?.[name] === undefined) {
        all[name] = enabled;
      } else {
        all[name] = primary[name];
      }
    });

    return all;
  }

  static async getGlobal(ctx: IContext): Promise<IScopedFeatureToggle[]> {
    const tableName = FeatureTogglesV2.getTableName(ctx);
    const db = FeatureTogglesV2.getDBInstance(ctx);
    const params: any = {
      TableName: tableName,
      Key: { entityID: "global" },
    };

    let clientVersions: IToggleClientVersions;
    const result = await db
      .get(params)
      .promise()
      .then((data: any) => {
        clientVersions = data.Item.minClientVersions;
        return data.Item.data;
      });

    const toggles: IScopedFeatureToggle[] = _.map(result, (enabled: boolean, name: string) => {
      const toggle: IScopedFeatureToggle = { ID: "global", name, enabled };
      const minClientVersions = _.get(clientVersions, String(name));
      if (minClientVersions) {
        toggle.minClientVersions = minClientVersions;
      }
      return toggle;
    });

    return toggles;
  }

  private static async getComplete(
    ctx: IContext,
    entityID?: string,
    secondaryID?: string,
  ): Promise<IFeatureTogglesFull> {
    const response = await FeatureTogglesV2.getForEntity(ctx, entityID, secondaryID);
    const { global } = response;
    const primary = entityID ? response[entityID] : undefined;
    const secondary = secondaryID ? response[secondaryID] : undefined;

    return {
      toggles: FeatureTogglesV2.mergeToggles(global.toggles, primary?.toggles, secondary?.toggles),
      minClientVersions: FeatureTogglesV2.mergeMinClientVersions(
        global.minClientVersions,
        primary?.minClientVersions,
        secondary?.minClientVersions,
      ),
    };
  }

  static async getOrgsByToggle(
    ctx: IContext,
    toggleID: string,
    enabled: boolean,
  ): Promise<string[]> {
    const db = FeatureTogglesV2.getDBInstance(ctx);
    const params = {
      TableName: FeatureTogglesV2.getTableName(ctx),
      FilterExpression: "contains(entityID, :dash) AND #d.#t = :toggle",
      ExpressionAttributeValues: {
        ":toggle": enabled,
        ":dash": "-",
      },
      ExpressionAttributeNames: {
        "#d": "data",
        "#t": toggleID,
      },
      ExclusiveStartKey: null,
    };

    let lastEvaluatedKey;
    const allItems: any[] = [];
    do {
      params.ExclusiveStartKey = lastEvaluatedKey;
      const { Items, LastEvaluatedKey } = await db.scan(params).promise();
      if (_.isArray(Items) && !_.isEmpty(Items)) {
        allItems.push(...Items);
      }
      lastEvaluatedKey = LastEvaluatedKey;
    } while (!_.isNil(lastEvaluatedKey));
    return allItems?.map((item: IFeatureToggleDBItem) => item.entityID);
  }

  static isUserAgentVersionHighEnoughFor(
    versions: IToggleClientVersions | undefined,
    toggleName: string,
    ctx: IContext,
  ): boolean {
    let appVersion = ctx.client?.userAgent?.browser?.version;
    const isNative = ctx.client?.userAgent?.isNative;
    let toggleVersion;

    if (versions && appVersion) {
      switch (ctx.client?.userAgent?.os?.name?.toLowerCase()) {
        case "ios":
          {
            toggleVersion = versions?.[toggleName]?.ios;
          }
          break;
        case "android":
          {
            toggleVersion = versions?.[toggleName]?.android;
          }
          break;
      }
    }

    let highEnough = true;

    if (toggleVersion && appVersion && isNative) {
      // Sanitizing app versions to leave only 3 places
      const numbers = appVersion.split(".", 3);

      while (numbers.length < 3) {
        numbers.push("0");
      }

      appVersion = numbers.join(".");
      highEnough = gte(appVersion, toggleVersion);
    }

    return highEnough;
  }

  // get the full list of toggles including overrides - not just enabled ones
  static async getCompleteForOrg(orgID: string, ctx: IContext): Promise<IScopedFeatureToggle[]> {
    const complete = await FeatureTogglesV2.getComplete(ctx, orgID);
    const result: IScopedFeatureToggle[] = [];

    _.forEach(complete.toggles, (enabled, name) => {
      result.push({ ID: orgID, name, enabled });
    });

    return result;
  }

  static async getForOrg(orgID: string, ctx: IContext): Promise<string[]> {
    const complete = await this.getComplete(ctx, orgID);
    const result: string[] = [];

    _.forEach(complete.toggles, (enabled, name) => {
      if (enabled && this.isUserAgentVersionHighEnoughFor(complete.minClientVersions, name, ctx)) {
        result.push(name);
      }
    });

    return result;
  }

  // get the full list of toggles including overrides - not just enabled ones
  static async getCompleteForUser(
    userProfile: User.IUser,
    ctx: IContext,
  ): Promise<IScopedFeatureToggle[]> {
    const complete = await FeatureTogglesV2.getComplete(ctx, userProfile.orgID, userProfile.ID);
    const result: IScopedFeatureToggle[] = [];

    _.forEach(complete.toggles, (enabled, name) => {
      result.push({ ID: userProfile.ID, name, enabled });
    });

    return result;
  }

  static async getForUser(user: User.IUser, ctx: IContext): Promise<string[]> {
    const complete = await this.getComplete(ctx, user.orgID, user.ID);
    const result: string[] = [];

    _.forEach(complete.toggles, (enabled, name) => {
      if (enabled && this.isUserAgentVersionHighEnoughFor(complete.minClientVersions, name, ctx)) {
        result.push(name);
      }
    });

    return result;
  }

  static async isGlobalToggleEnabled(toggleID: string, ctx: IContext): Promise<boolean> {
    const result: IFeatureTogglesFull = await FeatureTogglesV2.getComplete(ctx);
    const enabled = result.toggles[toggleID] || false;
    return enabled && this.isUserAgentVersionHighEnoughFor(result.minClientVersions, toggleID, ctx);
  }

  static async orgHasToggle(orgID: string, toggleID: string, ctx: IContext): Promise<boolean> {
    const result: (string | undefined)[] = await FeatureTogglesV2.getForOrg(orgID, ctx);
    const found = result.find((name: string | undefined) => name === toggleID);
    return !!found;
  }

  static async userHasToggle(user: User.IUser, toggleID: string, ctx: IContext): Promise<boolean> {
    const result: (string | undefined)[] = await FeatureTogglesV2.getForUser(user, ctx);
    const found = result.find((name: string | undefined) => name === toggleID);
    return !!found;
  }

  // eslint-disable-next-line max-params
  private static async updateToggles(
    action: string,
    toggles: string | string[],
    entityID: string,
    updatedVersions: IToggleClientVersions | null,
    ctx: IContext,
  ): Promise<any> {
    if (!toggles?.length) return;

    const toggleIDs: string[] = Array.isArray(toggles) ? toggles : [toggles];

    ctx.logger.info(`Performing ${action} toggles ${toggleIDs.join(", ")} for entity ${entityID}`);

    const tableName = FeatureTogglesV2.getTableName(ctx);
    const db = FeatureTogglesV2.getDBInstance(ctx);
    const params = {
      TableName: tableName,
      Key: { entityID },
    };

    let original: any;
    try {
      const dbItem = await db.get(params).promise();
      original = dbItem?.Item;
    } catch (err: any) {
      ctx.logger.error(`failed to ${action} toggles ${toggleIDs.join(", ")}`, err);
      throw err;
    }

    if (!original) {
      original = { entityID, data: {}, minClientVersions: {} };
    }

    toggleIDs.forEach((toggleID) => {
      switch (action) {
        case "enable":
          original.data[toggleID] = true;
          break;

        case "updateVersions":
          if (updatedVersions) {
            if (!original.minClientVersions) original.minClientVersions = {};
            if (original.minClientVersions?.[toggleID]) {
              _.merge(original.minClientVersions[toggleID], updatedVersions[toggleID]);
            } else {
              _.set(original.minClientVersions, [String(toggleID)], updatedVersions[toggleID]);
            }
          }
          break;

        case "deleteVersions":
          if (updatedVersions) {
            _.forIn(updatedVersions[toggleID], (value, client) => {
              delete original.minClientVersions?.[toggleID][client];
            });
          }
          break;

        case "disable":
          original.data[toggleID] = false;
          break;

        case "delete":
          delete original.data[toggleID];
          _.unset(original, `minClientVersions.${toggleID}`);
          break;

        default:
          break;
      }
    });

    try {
      return await db.put({ TableName: tableName, Item: original }).promise();
    } catch (err: any) {
      ctx.logger.error(`failed to ${action} toggles ${toggleIDs.join(", ")}`, err);
      throw err;
    }
  }

  static async deleteToggles(
    toggles: string | string[],
    entityID: string,
    ctx: IContext,
  ): Promise<any> {
    return FeatureTogglesV2.updateToggles("delete", toggles, entityID, null, ctx);
  }

  static async enableToggles(
    toggles: string | string[],
    entityID: string,
    ctx: IContext,
  ): Promise<any> {
    return FeatureTogglesV2.updateToggles("enable", toggles, entityID, null, ctx);
  }

  static async disableToggles(
    toggles: string | string[],
    entityID: string,
    ctx: IContext,
  ): Promise<any> {
    return FeatureTogglesV2.updateToggles("disable", toggles, entityID, null, ctx);
  }

  // eslint-disable-next-line max-params
  static async setToggleClientVersions(
    toggles: string | string[],
    entityID: string,
    clientVersions: IToggleClientVersions,
    ctx: IContext,
  ): Promise<any> {
    return FeatureTogglesV2.updateToggles("updateVersions", toggles, entityID, clientVersions, ctx);
  }

  // eslint-disable-next-line max-params
  static async deleteToggleClientVersions(
    toggles: string | string[],
    entityID: string,
    clientVersions: IToggleClientVersions,
    ctx: IContext,
  ): Promise<any> {
    return FeatureTogglesV2.updateToggles("deleteVersions", toggles, entityID, clientVersions, ctx);
  }

  private static mergeMinClientVersions(
    global?: IToggleClientVersions,
    primary?: IToggleClientVersions,
    secondary?: IToggleClientVersions,
  ): IToggleClientVersions | undefined {
    if (!primary && !secondary) {
      return global;
    }

    return _.merge(global, _.merge(primary, secondary));
  }

  /**
   * Until this library is replaced, or updated to use DynamoDBClient, this method provides a place for tests
   * to mock and ensure that the "unique test id" table suffix is applied correctly, even in libraries like
   * this one that don't use our dynamo package. (this is also why the method is public)
   */
  public static getTableName(ctx: IContext): string {
    if (ctx.params?.IsUnitTest) {
      /**
       * To mock this, use something like:
       *
       *   dynamoHelper = new LocalDynamoDBHelper("my-service-name");
       *   ...
       *   vi.spyOn(FeatureTogglesV2, "getTableName").mockImplementation(() => {
       *     return dynamoHelper.getTableName(FeatureTogglesV2.TABLE, ctx);
       *   });
       *
       * Better yet, mock the specific calls you need and bypass dynamodb completely:
       *
       *   vi.spyOn(FeatureTogglesV2, "userHasToggle").mockResolvedValue(true);
       *   vi.spyOn(FeatureTogglesV2, "getForOrg").mockResolvedValue([]);
       */
      throw new Error("You need to mock FeatureTogglesV2.getTableName");
    }
    return `${FeatureTogglesV2.TABLE}_${ctx.env}`;
  }
}
