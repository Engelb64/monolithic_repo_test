import moment from "moment";

import { OrgStatus, type IOrganization } from "@core/center-sdk";
import { FeatureTogglesV2, Utils, type IContext, type ILambdaContext } from "@core/common";
import { MicroService } from "@core/service";

import { Mongo } from "./mongo";
import { OrgUtils } from "./orgUtils";

type IEventData = {
  batchSize?: number;
  daily?: {
    amount: number;
    type: moment.unitOfTime.Base;
  };
  monthly?: {
    amount: number;
    type: moment.unitOfTime.Base;
  };
};

type IVerifyStatementEvent = {
  action: "verifyStatements";
  data: IEventData;
};

class CreditStatementsVerifier extends MicroService {
  dateNow = moment.utc();
  missingStatements: any[] = [];

  constructor(packageJSON: any, params?: any) {
    super(packageJSON);
    this.params = params;
  }

  private getOrgAccountCode(org: IOrganization): string {
    // @ts-expect-error these parameters don't match signatures
    return (
      // @ts-expect-error these parameters don't match signatures
      org?.cardPrograms?.find((program) => program.comdataID?.accountCode?.length === 5)?.comdataID
        .accountCode ?? null
    );
  }

  private async checkExpensesByDate(
    ctx: IContext,
    {
      orgID,
      startDate,
      endDate,
    }: {
      endDate: string;
      orgID: string;
      startDate: string;
    },
  ): Promise<boolean> {
    const lastMonthParams = {
      query: {
        orgid: orgID,
        limit: 1,
        sortorder: "desc",
        isOOP: "false",
        filter: `postedDateTime[range]:${startDate},${endDate}`,
      },
    };

    try {
      const result = await OrgUtils.invokeLambdaServiceRequest(ctx, {
        entity: "expenses",
        method: "GET",
        path: "/private",
        params: lastMonthParams,
      });
      return result.items?.length > 0;
    } catch (e) {
      ctx.logger.error(`Cannot get expenses for org ${orgID} from ${startDate} to ${endDate}`, {
        error: e,
      });
      return false;
    }
  }

  private async checkOrgStatements(ctx: IContext, org: IOrganization) {
    if (org.status === OrgStatus.Active && org.cardPrograms?.length) {
      const skipVerification = await FeatureTogglesV2.orgHasToggle(
        org.ID,
        "orgs.skip_statements_verification",
        ctx,
      );
      if (skipVerification) {
        ctx.logger.verbose(`Skipping statements verification for ${org.ID} org...`);
        return;
      }

      ctx.logger.verbose(`Getting org ${org.ID} expenses ...`);

      const { creditStatements, ID, name } = org;
      const accountCode = this.getOrgAccountCode(org);

      if (creditStatements?.lastStatementDateTime) {
        const { statementName, timeStamp } = creditStatements.lastStatementDateTime;
        const statementTimeStamp = moment.utc(timeStamp);

        const logData = {
          orgId: ID,
          orgName: name,
          statementType: "lastStatementDateTime",
          accountCode,
          statementName,
          timeStamp,
        };

        if (statementTimeStamp.isBefore(this.dateNow)) {
          const startDate = moment.utc(timeStamp).subtract(1, "month").toISOString();
          const endDate = moment.utc(timeStamp).subtract(36, "hours").toISOString();
          const hasExpensesForStatement = await this.checkExpensesByDate(ctx, {
            orgID: ID,
            startDate,
            endDate,
          });
          const lastPDFStatementDate =
            creditStatements.PDF?.timeStamp && moment.utc(creditStatements.PDF.timeStamp);

          if (
            hasExpensesForStatement &&
            (!lastPDFStatementDate ||
              lastPDFStatementDate.isBefore(statementTimeStamp.subtract(36, "h")))
          ) {
            ctx.logger.verbose("Organization did not get statement in given due date", { logData });
            this.missingStatements.push(logData);
          }
        }
      } else {
        ctx.logger.verbose(`Org ${ID} does not have lastStatementDateTime`, {
          orgId: ID,
          creditStatements,
        });
      }

      return;
    }
  }

  invoke(event: IVerifyStatementEvent, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.logger.verbose("Got an event", { event });
    ctx.params = this.params;
    ctx.user = {
      ID: "ORGANiZATIONS_SERVICE",
      loginID: "organizations-service@centerid.com",
      roles: ["CR"],
    } as any;

    return this.verifyStatements(ctx);
  }

  async verifyStatements(ctx: IContext): Promise<void> {
    ctx.logger.verbose("verifyStatements START. Getting all organizations from snapshots...");
    const orgs: IOrganization[] = await Mongo.getAllOrgs(ctx);

    for (const org of orgs) {
      await this.checkOrgStatements(ctx, org);
    }

    if (this.missingStatements.length) {
      ctx.logger.warn(
        `STATEMENTS_VERIFICATION_WARNING: ${this.missingStatements.length} statements are missing`,
        { missingStatements: this.missingStatements },
      );
    }

    ctx.logger.verbose("Statement verification complete");

    return;
  }
}

export default CreditStatementsVerifier;
