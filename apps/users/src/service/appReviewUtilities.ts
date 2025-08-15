import { CIDError, Time, Utils, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { Validators } from "@core/service";

import swagger from "./swagger.json";

export type IReview = {
  comments: string;
  isPositive: boolean;
  options: string[];
};

export class AppReviewUtilities {
  static async setAppReview(ctx: IContext, review: IReview, userID: string) {
    const { orgID, roles: userRoles } = ctx.user;
    const appVersion = ctx.client?.userAgent?.browser?.version;
    const iosVersion = ctx.client?.userAgent?.os?.version;
    ctx.logger.verbose(
      `Setting app review for the user ${userID}, org ${orgID}, app version ${appVersion}`,
    );

    const db = getDBClient(ctx);
    const ID = Utils.newID();
    const createdAt = Time.now();

    try {
      await db.write({
        tableName: "AppReviews",
        itemToPut: { ID, userID, review, orgID, appVersion, userRoles, iosVersion, createdAt },
      });
    } catch (err) {
      ctx.logger.error(`Error setting app review for user ${userID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}

export class SetAppReviewValidator extends Validators.RequestValidator {
  constructor() {
    super(swagger.definitions.AppReview);
  }
}
