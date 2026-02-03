import type { IContext, IUserBase } from "@core/common";
import { UserAuthorizer } from "@core/service";

import type { FronteggJWTPayload, ITokenUserInfoExtractor, UserInfo } from "../types";

type DynamoItemUser = {
  Item?: IUserBase;
};
export class FronteggTokenUserInfoExtractor implements ITokenUserInfoExtractor<FronteggJWTPayload> {
  constructor(private readonly ctx: IContext) {}

  public async extractUserInfo(payload: FronteggJWTPayload): Promise<UserInfo> {
    let dynamoUserID: string | undefined;
    let fronteggUserID: string | undefined;

    if (payload.type === "userToken") {
      dynamoUserID = payload.metadata?.[payload.tenantId];
      fronteggUserID = payload.sub;
    } else if (payload.type === "userApiToken") {
      dynamoUserID = payload.userMetadata?.[payload.tenantId];
      fronteggUserID = payload.userId;
    }

    if (!dynamoUserID || !fronteggUserID) {
      throw new Error(`Invalid payload in token of type ${payload.type}`);
    }

    const getUserResult = (await UserAuthorizer.getUser(dynamoUserID, this.ctx)) as DynamoItemUser;
    const user = getUserResult.Item;
    if (!user) {
      throw new Error(`User with ID ${dynamoUserID} not found in the DB`);
    }
    this.ctx.logger.verbose(`User ${user.loginID}, isFronteggLocked: ${user.isFronteggLocked}`);

    return {
      dynamoUserID,
      isEnabledInAuthProvider: !user.isFronteggLocked,
      userAlias: payload.email,
      authProviderKind: "frontegg",
    };
  }
}
