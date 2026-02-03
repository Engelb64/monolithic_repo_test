import { isNil } from "lodash";
import * as _ from "lodash";

import {
  Expenses as ExpenseService,
  Organizations,
  type IFlag,
  type IOrganization,
  type TMCName,
} from "@core/center-sdk";
import { ApiResponse, CIDError, Utils, type IContext } from "@core/common";
import { BaseTMC, PolicyTypeEnum, type Reference, type SpotnanaTMC } from "@core/tmcs";

import { ExpenseEventStore } from "./EventStore";
import { MongoBooking } from "./MongoBooking";
import { MongoBookingSource } from "./MongoBookingSource";
import { TMCOrganizations } from "./TMCOrganizations";

const TMC_NOT_CONFIGURED = "TMC is not configured for this organization";

type PolicyOverview = {
  ID: string;
  isDefault: boolean;
  name?: string;
};

export class PoliciesHandlingError extends CIDError {
  constructor(message: string, details?: any) {
    const options = details ? { details } : undefined;

    super(message, options);
  }
}

export default class Policies {
  public static async getOrganizationPolicies(
    orgID: string,
    ctx: IContext,
  ): Promise<PolicyOverview[]> {
    const organization = await Organizations.getOrganization(orgID, ctx);
    const tmcName = TMCOrganizations.getTMCNameFromOrg(organization);
    if (isNil(tmcName)) {
      throw new PoliciesHandlingError(TMC_NOT_CONFIGURED);
    }

    const tmcClient = BaseTMC.createTMCClient(ctx, tmcName, organization);
    // @ts-expect-error TS18048
    const tmcOrgID = organization.partnerFields[tmcClient.tmcName].orgID;
    const policies = await tmcClient.getPolicies(tmcOrgID);
    const defaultPolicy = await Policies.findDefaultPolicy(tmcOrgID, policies, tmcClient);

    return policies.map((policy) => {
      if (policy.id === defaultPolicy?.ID) {
        return defaultPolicy;
      }

      return {
        ID: policy.id,
        name: policy.name,
        isDefault: false,
      };
    });
  }

  static async getPolicyById(
    orgID: string,
    policyID: string,
    tmcClient: SpotnanaTMC,
  ): Promise<any> {
    const policy = await tmcClient.getPolicyDetails(orgID, policyID);
    return policy;
  }

  private static async findDefaultPolicy(
    orgID: string,
    policies: Reference[],
    tmcClient: SpotnanaTMC,
  ): Promise<PolicyOverview | null> {
    const defaultPolicyCandidates = [...policies].sort((policy) =>
      policy.name === "DEFAULT" ? -1 : 1,
    );

    for (const policy of defaultPolicyCandidates) {
      const policyDetails = await tmcClient.getPolicyDetails(orgID, policy.id);
      if (policyDetails.type === PolicyTypeEnum.DEFAULT) {
        return {
          ID: policy.id,
          name: "Default Policy",
          isDefault: true,
        };
      }
    }

    return null;
  }

  public static async getAllOrganizationPolicies(
    organization: IOrganization,
    tmc: TMCName,
    ctx: IContext,
  ): Promise<PolicyOverview[]> {
    const tmcName = TMCOrganizations.getTMCNameFromOrg(organization);
    // @ts-expect-error TS2345
    const tmcClient = BaseTMC.createTMCClient(ctx, tmcName, organization);
    const tmcOrgID = organization.partnerFields?.[tmc]?.orgID;
    // @ts-expect-error TS2345
    const policies = await tmcClient.getPolicies(tmcOrgID);

    return policies.map((policy) => {
      return {
        ID: policy.id,
        name: policy.name,
        isDefault: false,
      };
    });
  }

  public static async getAllOrgPoliciesDetails({
    tmc,
    organization,
    policyIds,
    ctx,
  }: {
    ctx: IContext;
    organization: IOrganization;
    policyIds: string[];
    tmc: TMCName;
  }) {
    const result = [];
    const tmcName = TMCOrganizations.getTMCNameFromOrg(organization);
    // @ts-expect-error TS2345
    const tmcClient = BaseTMC.createTMCClient(ctx, tmcName, organization);
    const tmcOrgID = organization.partnerFields?.[tmc]?.orgID;

    for (const policyId of policyIds) {
      // @ts-expect-error TS2345
      const policyDetails = await tmcClient.getPolicyDetails(tmcOrgID, policyId);
      // @ts-expect-error TS2345
      result.push(policyDetails);
    }
    return result;
  }

  static async checkPolicyViolation(bookingID, ctx) {
    const mongo = new MongoBooking(ctx);
    const mongoSource = new MongoBookingSource(ctx);
    try {
      const booking = await mongo.getBookingByID(bookingID);
      if (!booking) {
        throw ApiResponse.notFound(`Booking with ID ${bookingID} was not found`);
      }
      if (!booking?.expenseID) {
        ctx.logger.warn("No such expenseID for specify booking", booking?.ID);
        return;
      }
      const expense = await ExpenseService.getByID(ctx, {
        expenseID: booking?.expenseID,
      });
      if (!expense) {
        ctx.logger.warn("No found expense with ID", booking?.expenseID);
        return;
      }
      const flags = expense?.flags ?? [];
      //Clear tmcPolicy flags
      const tmcFlagIDs = flags
        .filter((flag) => flag?.type.includes("TmcPolicy"))
        .map((flag) => flag.ID);
      if (tmcFlagIDs) {
        const updates = { ID: expense.ID, orgID: expense.orgID, flagID: tmcFlagIDs };
        await ExpenseEventStore.writeEvent({
          // @ts-expect-error TS2345
          orgID: expense.orgID,
          eventType: "removeFlag",
          updates,
          ctx,
        });
      }
      //Check is booking has tmc
      if (booking?.tmc?.hasTMC) {
        //Get tmc Policies Violation + create flags
        const tmcSrc = booking?.sourceIDs?.find((src) => src?.sourceName === booking?.tmc?.tmcName);
        if (tmcSrc) {
          const tmcBookingSource = await mongoSource.getBookingSourceByID(tmcSrc?.sourceID?.ID);
          // @ts-expect-error TS2769
          const tmcInfo = _.get(tmcBookingSource, booking?.tmc?.tmcName, {});
          const ruleResultInfos = _.get(tmcInfo, "pnrInfo.policyInfo.ruleResultInfos", []);
          for (const ruleInfo of ruleResultInfos) {
            // @ts-expect-error TS2339
            const policyFlags: IFlag[] = ruleInfo?.violationInfos.map((item) => {
              return {
                ID: Utils.newID(),
                description: item?.predicateString,
                group: {
                  name: "Policy Violation",
                  type: "policyViolation",
                },
                source: "policy",
                title: "policyViolation flag",
                type: `${booking?.tmc?.tmcName}TmcPolicy`,
              };
            });
            if (policyFlags) {
              const updates = { ID: expense.ID, orgID: expense.orgID, flag: policyFlags };
              await ExpenseEventStore.writeEvent({
                // @ts-expect-error TS2345
                orgID: expense.orgID,
                eventType: "addFlag",
                updates,
                ctx,
              });
            }
          }
        }
      }
    } catch (err) {
      ctx.logger.error(`Check booking ${bookingID} policyViolation error`, err);
    }
  }
}
