import assert from "assert";

import type { IContext } from "@core/common";

import Secrets from "../../clients/Secrets";
import { Connector } from "./Connector";
import type { IConnectorInfo } from "./IConnectorInfo";

type AuthenticateInput = {
  credentials: Record<string, string>;
  clearCredentials?: boolean;
  forCenter?: boolean;
};

export abstract class ClientCredentialsConnector extends Connector {
  constructor(connectorInfo: IConnectorInfo) {
    assert(
      connectorInfo.authForm,
      "'authForm', which is required by ClientCredentialsConnector, was not found in the 'connectorInfo'.",
    );

    super(connectorInfo);
  }

  /**
   * getAuthForm returns the authentication form that is saved in connectorInfo, and that is sent to a client to
   * collect their ERP credentials.
   * @returns the authentication form
   */
  getAuthForm(): { fields: Record<string, string>[] } {
    const fields = this.connectorInfo.authForm;
    return { fields: fields ?? [] };
  }

  /**
   * saveAuthFormValues takes the client credentials and saves them in Secrets Manager.
   * @param credentials the credentials needed to authenticate with the ERP
   * @param ctx Center ID Context
   */
  public async authenticate(ctx: IContext, { credentials }: AuthenticateInput) {
    // There's no point in trying to pass the credentials to the ERP if they aren't even the right shape.
    if (!this.credentialsAreWellFormed(credentials, ctx)) {
      ctx.logger.error("The passed credentials were not well formed.");

      throw new Error("Unauthorized.");
    }

    let validCredentials;

    try {
      validCredentials = await this.validateCredentials(credentials, ctx);
    } catch (err) {
      ctx.logger.error("Failed to validate the credentials.", { error: err });

      throw new Error("Unauthorized.");
    }

    const key = this.getSecretsKey(ctx);
    await Secrets.save(ctx, {
      key,
      description: `ERP Credentials for ${ctx.user.orgID}`,
      value: validCredentials,
    });
  }

  /**
   * getAuthFormValues takes an IContext and returns whatever values were saved for the org and connector.
   * @param ctx Center ID Context
   * @returns the client credentials needed to authenticate with the ERP
   */
  public async getERPCredentials(ctx: IContext): Promise<Record<string, string>> {
    const key = this.getSecretsKey(ctx);

    return await Secrets.get(key, ctx);
  }

  /**
   * disconnect clear the saved client credentials and marks the connector as disconnected.
   * @param ctx Center ID Context
   * @returns
   */
  public async disconnect(ctx: IContext): Promise<void> {
    const key = this.getSecretsKey(ctx);

    await Secrets.delete(key, ctx);

    await super.disconnect(ctx);
  }

  /**
   * getSecretsKey contructs the key that is used to save/retrieve client credentials from Secrets Manager.
   * @param ctx Center ID Context
   * @returns the key used to get the client credentials saved in the Secrets Manager
   */
  protected getSecretsKey(ctx: IContext): string {
    return `connector.${ctx.env}.${ctx.user.orgID}.${this.getType()}`;
  }

  /**
   * credentialsAreWellFormed takes the credentials passed by the user and returns true of they are well formed
   * or false if they are not.
   * @param credentials credentials passed by the user
   * @returns true if the credentials are well formed, false if they are not.
   */
  protected credentialsAreWellFormed(credentials: Record<string, string>, ctx: IContext): boolean {
    const formFields = this.getAuthForm().fields;

    // are there missing required properties?
    for (const { required, propertyName } of formFields) {
      if (
        required && // @ts-expect-error TS2538
        credentials?.[propertyName] == undefined
      ) {
        ctx.logger.verbose(`Missing ${propertyName} from credentials.`);
        return false;
      }
    }

    return true;
  }

  /**
   * validateCredentials takes credentials passed by the user and tests them against the ERP to find out if they
   * are valid. It returns the credentials in whatever form we want to save them in (for instance, it might validate
   * the credentials by exchanging them for a token that we will save instead of the credentials themselves).
   * @param credentials credentials passed by the user
   * @param ctx
   * @returns whatever we need in order to send authenticated API calls the the ERP going forward.
   * @throws Error if the credentials are not valid.
   */
  public abstract validateCredentials(
    credentials: Record<string, string>,
    ctx: IContext,
  ): Promise<Record<string, string>>;
}
