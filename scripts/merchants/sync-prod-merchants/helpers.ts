import { error } from "console";
import { MongoClient, ReadPreferenceMode } from "mongodb";

import { Utils, type IContext } from "@core/common";
import { MongoInstance } from "@core/mongo";

/**
 * This is a secondary MongoInstance that allows us to interact with multiple MongoDB environments
 * (e.g. to read from prod and write to stage), which the static instance caching otherwise prevents.
 *
 * See SyncProdMerchants#getProdMongo for example use.
 */
export class SecondaryMongoInstance extends MongoInstance {
  /**
   * Instance version of getClient.
   */
  public getClient = async (): Promise<MongoClient> => {
    // @ts-expect-error TS2341 (overrule private property)
    const { ctx } = this;

    if (!ctx) {
      throw new Error("ctx must be set before trying to get a mongodb client");
    }
    return SecondaryMongoInstance.getClient(ctx);
  };

  // We only need one cached client for our needs
  private static cachedClient: MongoClient;

  public static async getClient(ctx: IContext): Promise<MongoClient> {
    // if secondary client is not initialized it is fine to use primary
    let { cachedClient } = this;
    if (!cachedClient) {
      const config = await MongoInstance.getConfig(ctx);
      const endpoint = MongoInstance.useStandardEndpoint
        ? config.standardEndpoint
        : config.privateEndpoint;
      if (!endpoint) {
        error("No mongodb endpoint found in config!", { config });
        throw new Error("No endpoint found in config!");
      }
      const clientOptions = config.clientOptions || {};
      cachedClient = new MongoClient(endpoint, {
        ...clientOptions,
        retryWrites: true,
        w: "majority",
        readPreference: ReadPreferenceMode.primary,
        readConcernLevel: "majority",
      });

      // No need for this kind of logging here
      // this.addEventLogging(ctx, cachedClient, config.logLevel);

      // MongoDB puts responsibility of retrying initial connection on application developer:
      // https://jira.mongodb.org/browse/NODE-834?focusedCommentId=1412582&page=com.atlassian.jira.plugin.system.issuetabpanels%3Acomment-tabpanel#comment-1412582
      try {
        await Utils.retry(
          () => cachedClient.connect(),
          (err) =>
            err.message?.includes("connection timed out") ||
            err.message?.includes("read ECONNRESET"),
          1,
        );
      } catch (err) {
        ctx.logger.error("MongoDB connection error", { error: err });
        throw err;
      }

      this.cachedClient = cachedClient;
    }
    return cachedClient;
  }

  public static async close(forced?: boolean): Promise<void> {
    if (this.cachedClient) {
      await this.cachedClient.close(forced);
    }
  }
}
