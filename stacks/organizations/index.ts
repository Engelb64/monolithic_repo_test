import { Schedule } from "aws-cdk-lib/aws-events";
import { use, type StackContext } from "sst/constructs";

import { RuleLambdaMacro, SNSSQSLambdaMacro } from "../packages/macros";
import { APIMacro } from "../packages/macros/api";
import { SQSLambdaMacro } from "../packages/macros/sqs-lambda/index";
import { SharedStack } from "../shared";
import { orgLambda } from "./lambda";

export const OrganizationStack = (ctx: StackContext) => {
  const { topics } = use(SharedStack);
  const { api } = APIMacro({ ctx, apiName: "organizations" });
  const lambda = orgLambda(ctx);

  SNSSQSLambdaMacro({
    ctx,
    topics: [
      topics.organizationUpsert,
      topics.organizationSetStatus,
      topics.creditStatementArrived,
      topics.organizationAddFundingSource,
      topics.organizationRemoveFundingSource,
      topics.dwollaEventFifo,
    ],
    name: "org-topics-queue",
    lambda,
  });

  SQSLambdaMacro({ ctx, name: "reimbursement-org", lambda, fifo: true });

  api.addRoutes(ctx.stack, {
    "DELETE /v3.0/{organizationID}": {
      function: lambda,
    },
    "GET /v3.0": {
      function: lambda,
    },
    "GET /v3.0/{organizationID}/private": {
      function: lambda,
    },
    "GET /v3.0/{organizationID}": {
      function: lambda,
    },
    "GET /v3.0/googlemapsapikey": {
      function: lambda,
    },
    "POST /v3.0": {
      function: lambda,
    },
    "POST /v3.0/search/{accountCode}/private": {
      function: lambda,
    },
    "POST /v3.0/search/orgs/private": {
      function: lambda,
    },
    "PUT /v3.0/{organizationID}": {
      function: lambda,
    },
    "PATCH /v3.0/{organizationID}/status": {
      function: lambda,
    },
    "PUT /v3.0/{organizationID}/verification": {
      function: lambda,
    },
    "DELETE /v3.0/{organizationID}/cardprograms/{instanceID}": {
      function: lambda,
    },
    "GET /v3.0/{organizationID}/cardprograms": {
      function: lambda,
    },
    "POST /v3.0/{organizationID}/cardprograms": {
      function: lambda,
    },
    "PATCH /v3.0/{organizationID}/cardprograms/{instanceID}": {
      function: lambda,
    },
    "GET /v3.0/{organizationID}/dwolla": {
      function: lambda,
    },
    "POST /v3.0/{organizationID}/dwolla": {
      function: lambda,
    },
    "PUT /v3.0/{organizationID}/dwolla/{fundingSourceID}": {
      function: lambda,
    },
    "DELETE /v3.0/{organizationID}/dwolla/{fundingSourceID}": {
      function: lambda,
    },
    "PATCH /v3.0/{organizationID}/dwolla": {
      function: lambda,
    },
    "DELETE /v3.0/{organizationID}/dwolla": {
      function: lambda,
    },
    "POST /v3.0/search/orgs/multientity/private": {
      function: lambda,
    },
  });

  RuleLambdaMacro({
    ctx,
    lambda,
    name: "verify-statements",
    description:
      "Verify Statements event, triggers organizations service to verify credit statements for each org",
    schedule: Schedule.cron({ hour: "10" }),
  });

  return {
    api,
  };
};
