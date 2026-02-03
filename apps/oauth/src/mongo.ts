import type { Document, ObjectId } from "mongodb";

import { CIDError, Time, Utils, type IContext } from "@core/common";
import {
  MongoInstance,
  NoOrgDefaultTransformer,
  transformToMongoID,
  type MongoWrapper,
} from "@core/mongo";

import type { IAuthChallenge, ILoginSettings, ILoginSettingsAllowedDomain } from "./types";

export class Mongo {
  private static instance: MongoInstance | undefined;

  private static getInstance(ctx: IContext, dbName?: string): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, dbName || "Center");
      this.instance.setCtx(ctx);
    }
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  static async getLoginSettingsWrapper(ctx: IContext, dbName?: string): Promise<MongoWrapper> {
    return await Utils.retry(
      async () => {
        const instance = this.getInstance(ctx, dbName);
        const transformer = new NoOrgDefaultTransformer(ctx, "ID");
        return await instance.getWrapper("LoginSettings", transformer);
      },
      () => true,
      3,
    );
  }

  static async areDomainsUsedInAnyOrgExceptCurrentOne(
    ctx: IContext,
    currentOrgId: string,
    domains: string[],
  ): Promise<any> {
    const wrapper = await this.getLoginSettingsWrapper(ctx);
    let data: Document;

    try {
      // @ts-expect-error TS2322
      data = await wrapper.findOne({
        $and: [
          { _id: { $ne: transformToMongoID(currentOrgId) as unknown as ObjectId } },
          { "allowedDomains.domain": { $in: domains } },
          { "allowedDomains.isVerified": true },
        ],
      });
    } catch (err) {
      ctx.logger.error("Could not check if domains are used in other orgs", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    return {
      areDomainsUsedInAnyOrgExceptCurrentOne: !!data,
      usedDomains: data
        ? data.allowedDomains
            .filter((domain: ILoginSettingsAllowedDomain) => domains.includes(domain.domain))
            .map((d) => d.domain)
        : [],
    };
  }

  static async getLoginSettingsByEmailDomain(
    ctx: IContext,
    emailDomain: string | undefined,
  ): Promise<ILoginSettings | undefined> {
    if (!emailDomain) {
      return undefined;
    }
    const wrapper = await this.getLoginSettingsWrapper(ctx);
    let data: Document | null;

    try {
      data = await wrapper.findOne({
        allowedDomains: {
          $elemMatch: { domain: emailDomain, isVerified: true },
        },
      });
    } catch (err) {
      ctx.logger.error("Could not get login settings by email domain", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    return (data as ILoginSettings) || undefined;
  }

  static async getLoginSettingsByOrgId(ctx: IContext, orgID: string): Promise<ILoginSettings> {
    const wrapper = await this.getLoginSettingsWrapper(ctx);
    let data: Document;

    try {
      // @ts-expect-error TS2322
      data = await wrapper.findByID(orgID);
    } catch (err) {
      ctx.logger.error("Could not get login settings by orgId", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    // @ts-expect-error TS2322
    if (!data) return null;

    return data as ILoginSettings;
  }

  static async upsertLoginSettingsByOrgId(
    ctx: IContext,
    orgID: string,
    loginSettings: Partial<ILoginSettings>,
  ): Promise<void> {
    const wrapper = await this.getLoginSettingsWrapper(ctx);
    let data: Document;

    try {
      // @ts-expect-error TS2322
      data = await wrapper.findByID(orgID);
    } catch (err) {
      ctx.logger.error("Could not get login settings by orgId", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    if (data) {
      try {
        await wrapper.updateByID(orgID, { $set: loginSettings });
      } catch (err) {
        ctx.logger.error("Could not get login settings by orgId", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw err;
      }
    } else {
      try {
        await wrapper.insert({ ...loginSettings, ID: orgID });
      } catch (err) {
        ctx.logger.error("Could not insert login settings", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw err;
      }
    }
  }

  private static async getAuthChallengesWrapper(ctx: IContext): Promise<MongoWrapper> {
    const instance = this.getInstance(ctx);
    const transformer = new NoOrgDefaultTransformer(ctx, "ID");
    return await instance.getWrapper("AuthChallenges", transformer);
  }

  static async createAuthChallenge(
    ctx: IContext,
    authChallenge: Partial<IAuthChallenge>,
  ): Promise<void> {
    const wrapper = await this.getAuthChallengesWrapper(ctx);
    try {
      await wrapper.insert({
        ID: Utils.newID(),
        email: authChallenge.email,
        secretLoginCode: authChallenge.secretLoginCode,
        expiryDate: Time.DateTime.utc().plus({ minutes: 1 }).toJSDate(),
      });
    } catch (err) {
      ctx.logger.error("Could not insert auth challenge", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async getAuthChallengeByEmail(ctx: IContext, email: string): Promise<IAuthChallenge> {
    const wrapper = await this.getAuthChallengesWrapper(ctx);
    let docs: Document[];

    try {
      docs = await wrapper.findArray({ email });
    } catch (err) {
      ctx.logger.error("Could not get auth challenge by email", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    // @ts-expect-error TS2322
    if (!docs || docs.length === 0) return null;

    // Return the latest one
    const latestDoc = docs.reduce((a, b) =>
      new Date(a.expiryDate) > new Date(b.expiryDate) ? a : b,
    ) as IAuthChallenge;
    // @ts-expect-error TS2322
    if (Time.DateTime.utc().toJSDate() > latestDoc.expiryDate) return null;

    return latestDoc;
  }

  static async removeAllAuthChallengesByEmail(ctx: IContext, email: string): Promise<void> {
    const wrapper = await this.getAuthChallengesWrapper(ctx);

    try {
      await wrapper.hardDeleteMany({ email });
    } catch (err) {
      ctx.logger.error("Could not delete auth challenges", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  private static async getUsedSSOAssertionsWrapper(ctx: IContext): Promise<MongoWrapper> {
    const instance = this.getInstance(ctx);
    const transformer = new NoOrgDefaultTransformer(ctx, "ID");
    return await instance.getWrapper("UsedSSOAssertions", transformer);
  }

  static async createUsedSSOAssertion(ctx: IContext, assertionId: string): Promise<void> {
    const wrapper = await this.getUsedSSOAssertionsWrapper(ctx);
    try {
      await wrapper.insert({
        ID: Utils.newID(),
        assertionId,
        usedDate: Time.DateTime.utc().toJSDate(),
      });
    } catch (err) {
      ctx.logger.error("Could not insert used sso assertion", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async wasAssertionAlreadyUsed(ctx: IContext, assertionId: string): Promise<boolean> {
    const wrapper = await this.getUsedSSOAssertionsWrapper(ctx);
    let data: Document;

    try {
      // @ts-expect-error TS2322
      data = await wrapper.findOne({ assertionId });
    } catch (err) {
      ctx.logger.error("Could not get assertion by orgId", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }

    return !!data;
  }

  static async removeAllUnneededUsedAssertions(ctx: IContext): Promise<void> {
    const wrapper = await this.getUsedSSOAssertionsWrapper(ctx);

    try {
      await wrapper.hardDeleteMany({
        usedDate: { $lt: Time.DateTime.utc().minus({ hours: 24 }).toJSDate() },
      });
    } catch (err) {
      ctx.logger.error("Could not removeAllUnneededUsedAssertions", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}
