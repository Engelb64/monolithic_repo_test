import type { Context as LambdaContext, SNSEvent, SNSMessage } from "aws-lambda";

import type { IOrganizationSpend } from "@core/center-sdk";
import { RoleCode, Utils, type IDependencies } from "@core/common";
import { MicroService } from "@core/service";

import packageJSON from "../package.json";
import { ExpenseVerifier, type IVerificationSummary } from "./ExpenseVerifier";
import { OrgSpendVerifier } from "./OrgSpendVerifier";

export class SNSService extends MicroService {
  params: IDependencies;

  private static _instance: SNSService;
  public static instance(params: IDependencies): SNSService {
    if (!SNSService._instance) {
      SNSService._instance = new SNSService(params);
    }

    return SNSService._instance;
  }

  private constructor(params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: SNSEvent, lambdaContext: LambdaContext): Promise<void> {
    const ctx = this.createCIDContext(lambdaContext);
    ctx.requestID = lambdaContext.awsRequestId || Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user.ID = "EXPENSE_VERIFIER_SERVICE";
    ctx.user.loginID = "expense-verifier-service@centerid.com";
    ctx.user.roles = [RoleCode.CR];
    const requestMeta = this.getRequestMeta(event);
    ctx.logger.set({ requestmeta: requestMeta });
    ctx.calledBy = requestMeta.calledBy;

    // @ts-expect-error TS2532
    const snsMessage: SNSMessage = event.Records[0].Sns;
    if (snsMessage.Subject === "ExpenseVerification") {
      // Posted Expenses validation
      const message: IVerificationSummary = JSON.parse(snsMessage.Message);
      return ExpenseVerifier.instance().verify(ctx, message);
    }
    if (snsMessage.Subject === "OrganizationSpend") {
      // Organization spend validation
      const message: IOrganizationSpend = JSON.parse(snsMessage.Message);
      return OrgSpendVerifier.instance().verify(ctx, message);
    }

    ctx.logger.error("Unknown subject in event", event);
  }
}
