import type { Api, IContext } from "@core/common";

import Secrets from "../../clients/Secrets";
import { Connector } from "./Connector";
import { ERP_TYPE_CODE } from "./ERP_TYPE_CODE";
import type { IAccessToken } from "./IAccessToken";
import type { IConnectorInfo } from "./IConnectorInfo";

export abstract class OAuthConnector extends Connector {
  protected constructor(connectorInfo: IConnectorInfo) {
    super(connectorInfo);
  }

  abstract getAuthorizationURL(landingPageURL: string, ctx: IContext): string;
  abstract handleAuthCallback(request: Api.IRequest, ctx: IContext);

  static getKeyForUserOAuthToken(
    ctx: IContext,
    connectorType: string,
    orgID: string = ctx.user.orgID,
  ) {
    return `connector.${ctx.env}.${orgID}.${connectorType}`;
  }

  async getToken(ctx: IContext): Promise<IAccessToken> {
    const key = OAuthConnector.getKeyForUserOAuthToken(ctx, this.getType());
    return await Secrets.get(key, ctx);
  }

  async revokeAccessToken(orgID: string, ctx: IContext): Promise<void> {
    // TODO: We eventually want to move this logic to QuickBooksOnlineConnector.ts since this is QBO specific
    // We are only saving user auth token for QBO so we don't need to delete for other ERPs
    if (this.getType() === ERP_TYPE_CODE.QuickBooks) {
      const key = OAuthConnector.getKeyForUserOAuthToken(ctx, this.getType(), orgID);

      await Secrets.delete(key, ctx);
    }
  }
}
