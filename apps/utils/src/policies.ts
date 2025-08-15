import * as _ from "lodash";

import { NOT_REVIEWED_STATUSES } from "@core/center-sdk";
import { ApiResponse, type Api, type IContext } from "@core/common";
import { Validators } from "@core/service";

import { SQSManager } from "./SQSManager";

export type PolicyRunJobOptions = {
  days: number;
  orgs: string[];
  rules: string[];
  status: string;
  type: string;
};

export class Policies {
  static async run(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.RunExpensePolicyBody,
    );
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    const orgID = request.pathParams?.orgID;
    if (!orgID) return ApiResponse.notFound("orgID");

    const { days, rules } = body;
    const status = body.status ?? NOT_REVIEWED_STATUSES;

    const messageBody: PolicyRunJobOptions = {
      days,
      status: status.join(","),
      rules,
      orgs: [orgID],
      type: "globalPolicyRun",
    };
    try {
      ctx.logger.verbose("The next message will be send to globalPolicyRun", { messageBody });
      await SQSManager.sendSQSMessage<PolicyRunJobOptions>(ctx, messageBody, "globalPolicyRun");
      return ApiResponse.noContent();
    } catch (error) {
      ctx.logger.error("Enqueue failed", { error });
      return ApiResponse.serverError(error);
    }
  }
}
