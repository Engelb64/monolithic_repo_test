import _ from "lodash";

import type { IContext, User } from "..";
import type { IFeatureToggle, IScopedFeatureToggle } from "../interfaces/FeatureToggles";
import * as AWSUtils from "./AWSUtils";

const FEATURE_TOGGLES_FILENAME = "feature-toggles.json";

export class FeatureToggles {
  static _cachedResponse: any;
  static _invalidateCache = true;

  // We want to invalidate FeatureToggles once on every Lambda invocation and when toggles changed excilicitly
  static invalidateCache() {
    FeatureToggles._invalidateCache = true;
  }

  static async getAll(ctx: IContext): Promise<IFeatureToggle[]> {
    if (FeatureToggles._cachedResponse && !FeatureToggles._invalidateCache) {
      ctx.logger.verbose(`Using ${FEATURE_TOGGLES_FILENAME} cache...`);
      return JSON.parse(FeatureToggles._cachedResponse.Body.toString());
    }
    const S3 = _.get(ctx, "params.S3");
    const params: any = {
      Bucket: process.env.CID_CONFIG_BUCKET || ctx.config?.buckets?.config,
      Key: FEATURE_TOGGLES_FILENAME,
    };
    if (FeatureToggles._cachedResponse) {
      params.IfModifiedSince = FeatureToggles._cachedResponse.LastModified;
    }
    let countDownTime = 5000;
    const timeFn = _.get(ctx, "lambdaContext.getRemainingTimeInMillis");
    if (timeFn) countDownTime = timeFn();
    if (countDownTime < 5000) {
      ctx.logger.warn(
        `Getting ${FEATURE_TOGGLES_FILENAME} from S3 with very little time left ${countDownTime}`,
        params,
      );
    } else {
      ctx.logger.info(`Getting ${FEATURE_TOGGLES_FILENAME} from S3...`, params);
    }

    const s3 = AWSUtils.createS3(ctx);
    try {
      FeatureToggles._cachedResponse = await s3.getObject(params).promise();
    } catch (err: any) {
      if (FeatureToggles._cachedResponse && err.statusCode === 304) {
        ctx.logger.info(`${FEATURE_TOGGLES_FILENAME} not modified. Using cache...`);
        return FeatureToggles._cachedResponse;
      }
      ctx.logger.error(`Error retrieving ${FEATURE_TOGGLES_FILENAME} from S3.`);
      throw err;
    }
    FeatureToggles._invalidateCache = false;

    return JSON.parse(FeatureToggles._cachedResponse.Body.toString());
  }

  // get the full list of toggles including overrides - not just enabled ones
  static async getCompleteForOrg(orgID: string, ctx: IContext): Promise<IScopedFeatureToggle[]> {
    const allToggles = await FeatureToggles.getAll(ctx);

    //Create a map including only the toggles that are enabled.
    //We do this so we don't disclose unreleased features.
    ctx.logger.info("Determining org's feature toggles...");
    const orgCompleteToggles: IScopedFeatureToggle[] = [];

    allToggles.forEach((toggle) => {
      let { enabled } = toggle;

      if (enabled === undefined) {
        enabled = false;
      }
      //If an org is specified, then see if we should enable or disable.
      if (_.isArray(toggle.orgs)) {
        const match = _.find(toggle.orgs, (org: IScopedFeatureToggle) => {
          return org.ID === orgID;
        });
        if (match?.enabled !== undefined) {
          enabled = match.enabled;
        }
      }

      orgCompleteToggles.push({
        ID: orgID,
        name: toggle.name,
        enabled: !!enabled,
      });
    });

    _.sortBy(orgCompleteToggles, (ft) => {
      return ft.name ? ft.name : "";
    });

    ctx.logger.info("Org's complete feature toggles", orgCompleteToggles);
    return orgCompleteToggles;
  }

  static async getForOrg(orgID: string, ctx: IContext): Promise<(string | undefined)[]> {
    const complete = await this.getCompleteForOrg(orgID, ctx);
    const enabled: (string | undefined)[] = complete
      .filter((toggle) => toggle.enabled)
      .map((toggle) => toggle.name);
    return enabled;
  }

  // get the full list of toggles including overrides - not just enabled ones
  static async getCompleteForUser(
    userProfile: User.IUser,
    ctx: IContext,
  ): Promise<IScopedFeatureToggle[]> {
    const allToggles = await FeatureToggles.getAll(ctx);

    //Create a map including only the toggles that are enabled.
    //We do this so we don't disclose unreleased features.
    ctx.logger.verbose("Determining user's feature toggles...");
    const myToggles: IScopedFeatureToggle[] = [];

    allToggles.forEach((toggle) => {
      let { enabled } = toggle;

      if (enabled === undefined) {
        enabled = false;
      }

      //If an org is specified, then see if we should enable or disable.
      if (_.isArray(toggle.orgs)) {
        const match = _.find(toggle.orgs, (org: IScopedFeatureToggle) => {
          return org.ID === userProfile.orgID;
        });
        if (match) {
          enabled = match.enabled === undefined ? false : match.enabled;
        }
      }

      //If a user is specified, then see if we should enable or disable.
      if (_.isArray(toggle.users)) {
        const match = _.find(toggle.users, (toggleUser: IScopedFeatureToggle) => {
          return toggleUser.ID === userProfile.ID;
        });
        if (match) {
          enabled = match.enabled === undefined ? false : match.enabled;
        }
      }

      myToggles.push({
        ID: userProfile.ID,
        name: toggle.name,
        enabled: !!enabled,
      });
    });

    _.sortBy(myToggles, (ft) => {
      return ft.name ? ft.name : "";
    });

    ctx.logger.verbose("User's complete feature toggles", myToggles);
    return myToggles;
  }

  static async getForUser(user: User.IUser, ctx: IContext) {
    const complete = await this.getCompleteForUser(user, ctx);
    const enabled: (string | undefined)[] = complete
      .filter((toggle) => toggle.enabled)
      .map((toggle) => toggle.name);
    return enabled;
  }

  static async orgHasToggle(orgID: string, toggleName: string, ctx: IContext): Promise<boolean> {
    const toggles = await FeatureToggles.getForOrg(orgID, ctx);
    return _.includes(toggles, toggleName);
  }
}
