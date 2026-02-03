import _ from "lodash";
import type { Document, ObjectId } from "mongodb";

import type { ICardProgramInstance } from "@core/cards-sdk";
import {
  ScheduleCadence,
  type IDwollaFields,
  type IOrganization,
  type OrgStatus,
} from "@core/center-sdk";
import type { IContext } from "@core/common";
import {
  MongoInstance,
  NoOrgDefaultTransformer,
  revertToStringID,
  transformToMongoID,
  type MongoWrapper,
} from "@core/mongo";

export class Mongo {
  private static instance: MongoInstance | undefined = undefined;

  private static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private static async getWrapper(ctx: IContext): Promise<MongoWrapper> {
    const instance = this.getInstance(ctx);
    const transformer = new NoOrgDefaultTransformer(ctx, "ID");
    return await instance.getWrapper("Organization", transformer);
  }

  private static orgFromDocument(document: Document): IOrganization {
    const organization = { ...document } as unknown as IOrganization;

    if (document._id) {
      const [ID] = revertToStringID(document._id.ID);
      organization.ID = ID;
      // @ts-expect-error type incorrect since not using document
      delete organization._id;
    }

    return organization;
  }

  static async getAllOrgs(
    ctx: IContext,
    params: {
      isProjectingOnlyIDs?: boolean;
      limit?: number;
      skip?: number;
    } = {},
  ): Promise<IOrganization[]> {
    const { limit, skip, isProjectingOnlyIDs } = params;
    const wrapper = await this.getWrapper(ctx);
    const projection = isProjectingOnlyIDs ? { _id: 1 } : undefined;
    const data = await wrapper.findArray({}, { limit, skip, projection });

    return data.map((document: Document) => Mongo.orgFromDocument(document));
  }

  static async getOrgByID(ctx: IContext, orgID: string): Promise<IOrganization> {
    const wrapper = await this.getWrapper(ctx);
    let data: Document | null;

    try {
      data = await wrapper.findByID(orgID);
    } catch (err) {
      ctx.logger.warn("Could not get org by id", { error: err });
    }
    // @ts-expect-error these parameters don't match signatures
    if (!data) return null;

    return Mongo.orgFromDocument(data);
  }

  static async getOrgsByAccountCode(ctx: IContext, accountCode: string): Promise<IOrganization[]> {
    const wrapper = await this.getWrapper(ctx);
    let data: Document[] | undefined;
    try {
      data = await wrapper.findArray({
        "cardPrograms.comdataID.accountCode": accountCode,
      });
    } catch (ex) {
      // not found is a valid result
      // @ts-expect-error instance of check
      if (ex.statusCode != "404") {
        ctx.logger.error("Mongodb error - organizations/api.ts/_getOrgByID", {
          error: ex,
        });
        throw ex;
      }
    }
    if (!data) return [];

    return data.map((document) => Mongo.orgFromDocument(document)) as IOrganization[];
  }

  static async getOrgsByCustomerID(ctx: IContext, customerId: string): Promise<IOrganization[]> {
    const wrapper = await this.getWrapper(ctx);
    let data: Document[] | undefined;
    try {
      data = await wrapper.findArray({
        "cardPrograms.comdataID.customerID": customerId,
      });
    } catch (ex) {
      // not found is a valid result
      // @ts-expect-error instance of check
      if (ex.statusCode != "404") {
        ctx.logger.error("Mongodb error - organizations/api.ts/getOrgsByCustomerID", {
          error: ex,
        });
        throw ex;
      }
    }
    if (!data) return [];

    return data.map((document) => Mongo.orgFromDocument(document)) as IOrganization[];
  }

  static getFilter(value: string) {
    return {
      $regex: `${value}.*`,
      $options: "i",
    };
  }

  static async getOrgsByName(
    ctx: IContext,
    {
      name,
      limit,
      status,
      skip,
      accountCode,
      isProjectingOnlyIDs,
    }: {
      accountCode?: string;
      isProjectingOnlyIDs?: boolean;
      limit?: number;
      name?: string;
      skip?: number;
      status?: OrgStatus;
    } = {},
  ): Promise<IOrganization[]> {
    const wrapper = await this.getWrapper(ctx);
    const projection = isProjectingOnlyIDs ? { _id: 1 } : undefined;
    const filter = {};

    // @ts-expect-error types?
    if (name) filter.name = this.getFilter(name);
    // @ts-expect-error types?
    if (status) filter.status = this.getFilter(status);
    if (accountCode) filter["cardPrograms.comdataID.accountCode"] = this.getFilter(accountCode);

    const data = await wrapper.findArray(filter, { limit, skip, projection });
    return data.map((document: Document) => Mongo.orgFromDocument(document));
  }

  static async getOrgsByIDs(ctx: IContext, orgIDs: string[]): Promise<IOrganization[]> {
    const wrapper = await this.getWrapper(ctx);
    try {
      const data = await wrapper.findArray({
        _id: {
          $in: orgIDs.map((id) => transformToMongoID(id) as unknown as ObjectId),
        },
      });
      return (data || []).map((document: Document) =>
        this.orgFromDocument(document),
      ) as IOrganization[];
    } catch (ex) {
      // not found is a valid result
      // @ts-expect-error not checking instanceof error
      if (ex.statusCode != "404") {
        ctx.logger.error("Mongodb error - organizations/api.ts/_queryOrgsByIDs", { error: ex });
        throw ex;
      }
    }
    return [];
  }

  static async getOrgsByTMC(ctx: IContext, tmc: string): Promise<IOrganization[]> {
    const wrapper = await this.getWrapper(ctx);
    const results = await wrapper.findArray({
      [`partnerFields.${tmc}.orgID`]: { $exists: 1 },
    });
    return results as IOrganization[];
  }

  static async createOrg(ctx: IContext, org: IOrganization): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.insert(org);
  }

  // Travel service is a subscriber to eventbus-organization-upsert-* messages
  // skipEvent if you don't want other subscribers to get a message
  static async updateOrg(
    ctx: IContext,
    {
      orgID,
      data,
      skipEvent,
    }: {
      data: Partial<IOrganization>;
      orgID: string;
      skipEvent?: boolean;
    },
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    if (skipEvent) ctx.logger.verbose(`Skipping upsert event for org ${orgID}`, { data });
    await wrapper.updateByID(orgID, { $set: data }, { skipEvent });
  }

  static async updateOrgStatus(ctx: IContext, orgID: string, status: OrgStatus): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateByID(orgID, { $set: { status } });
  }

  static async kycComplete(ctx: IContext, orgID: string): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateByID(orgID, { $set: { kycAMLComplete: true } });
  }

  static async updateCreditStatement(
    ctx: IContext,
    {
      orgID,
      statementType,
      creditStatement,
    }: {
      creditStatement: {
        statementName: string;
        timeStamp: string;
      };
      orgID: string;
      statementType: string;
    },
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateByID(orgID, {
      $set: { [`creditStatements.${statementType}`]: creditStatement },
    });
  }

  static async deleteOrg(ctx: IContext, orgID: string): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.hardDeleteByID(orgID);
  }

  static async deleteAllOrgs(ctx: IContext): Promise<void> {
    if (ctx.env === "prod") {
      throw new Error("Cannot delete all orgs in prod");
    }

    const wrapper = await this.getWrapper(ctx);
    await wrapper.hardDeleteAll();
  }

  static async getCardPrograms(ctx: IContext, orgID: string): Promise<ICardProgramInstance[]> {
    const wrapper = await this.getWrapper(ctx);
    const org = await wrapper.findByID(orgID);
    if (!org?.cardPrograms) return [];
    return org.cardPrograms;
  }

  static async addCardProgram(ctx: IContext, orgID: string, cardProgram: ICardProgramInstance) {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.insertToNestedArray(orgID, "cardPrograms", cardProgram);
  }

  static async updateCardProgram(
    ctx: IContext,
    {
      orgID,
      cardProgramID,
      updates,
    }: {
      cardProgramID: string;
      orgID: string;
      updates: Partial<ICardProgramInstance>;
    },
  ) {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateItemInNestedArray({
      id: orgID,
      arrayName: "cardPrograms",
      filter: { ID: cardProgramID },
      item: updates,
    });
  }

  static async deleteCardProgram(ctx: IContext, orgID: string, cardProgramID: string) {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.deleteFromNestedArray({
      id: orgID,
      arrayName: "cardPrograms",
      item: {
        ID: cardProgramID,
      },
    });
  }

  static async addDwollaCustomer(ctx: IContext, orgID: string, customerID: string): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    const dwollaFields: IDwollaFields = {
      name: "dwolla",
      label: "Dwolla",
      customerID,
      fundingSources: [],
      isDirectReimbursable: false,
      maxExpenseAmount: ctx.env === "prod" ? 7500000 : 1000000,
      wasDirectPolicyEverSelected: false,
      paymentSchedule: { cadence: ScheduleCadence.FirstAndFifteenth },
    };
    await wrapper.updateByID(orgID, {
      $set: { "partnerFields.dwolla": dwollaFields },
    });
  }

  static async updateDwollaCustomer(
    ctx: IContext,
    orgID: string,
    body: Partial<IDwollaFields>,
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);

    const set: Document = {};
    if ("isDirectReimbursable" in body) {
      set["partnerFields.dwolla.isDirectReimbursable"] = body.isDirectReimbursable;
      if (body.isDirectReimbursable) {
        set["partnerFields.dwolla.wasDirectPolicyEverSelected"] = true;
      }
    }

    if ("maxExpenseAmount" in body) {
      set["partnerFields.dwolla.maxExpenseAmount"] = body.maxExpenseAmount;
    }

    if ("fundingSources" in body) {
      set["partnerFields.dwolla.fundingSources"] = body.fundingSources;
    }

    if ("paymentSchedule" in body) {
      set["partnerFields.dwolla.paymentSchedule"] = body.paymentSchedule;
    }

    if ("isDailyScheduleAllowed" in body) {
      set["partnerFields.dwolla.isDailyScheduleAllowed"] = body.isDailyScheduleAllowed;
    }

    if ("isNextDayPaymentAllowed" in body) {
      set["partnerFields.dwolla.isNextDayPaymentAllowed"] = body.isNextDayPaymentAllowed;
    }

    if (!_.isEmpty(set)) {
      await wrapper.updateByID(orgID, {
        $set: set,
      });
    }
  }

  static async deleteDwollaCustomer(ctx: IContext, orgID: string): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateByID(orgID, {
      $unset: { "partnerFields.dwolla": "" },
    });
  }

  static async addDwollaFundingSource(
    ctx: IContext,
    orgID: string,
    data: Record<string, any>,
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    const fundingSource = {
      id: data.id,
    };
    await wrapper.insertToNestedArray(orgID, "partnerFields.dwolla.fundingSources", fundingSource);
  }

  static async removeDwollaFundingSource(
    ctx: IContext,
    orgID: string,
    data: Record<string, any>,
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    const fundingSource = {
      id: data.id,
    };
    await wrapper.deleteFromNestedArray({
      id: orgID,
      arrayName: "partnerFields.dwolla.fundingSources",
      item: fundingSource,
    });
  }

  static async getDwollaCustomer(ctx: IContext, orgID: string): Promise<IDwollaFields> {
    const data = await this.getOrgByID(ctx, orgID);
    const { dwolla } = Mongo.orgFromDocument(data).partnerFields as { dwolla: IDwollaFields };
    return dwolla;
  }

  static async updateOrgsByAccountCode(
    ctx: IContext,
    codes: string[],
    data: Record<string, any>,
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    const filter = { "cardPrograms.comdataID.accountCode": { $in: codes } };
    const update = { $set: data };
    await wrapper.updateMany(filter, update);
  }
}
