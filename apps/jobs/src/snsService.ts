import _ from "lodash";

import { Utils, type ILambdaContext } from "@core/common";
import { MicroService } from "@core/service";

import { ExpensesStatusChange } from "./jobTypes/bulkOperation";
import { ExpensesExports } from "./jobTypes/expensesExports";
import ExportVirtualCards from "./jobTypes/exportVirtualCards";
import { BulkOperation, bulkSnsEventHandlers } from "./jobTypes/genericBulkOperation";
import { ImportCostCenters } from "./jobTypes/ImportCostCenters";
import { ImportListItems } from "./jobTypes/importListItems";
import { ImportMapping } from "./jobTypes/importMapping";
import { ImportUsers } from "./jobTypes/importUsers";
import { MappingRuleItemsExport } from "./jobTypes/mappingRuleItemsExport";
import { UsersExport } from "./jobTypes/usersExport";
import { JobUtils } from "./jobUtils";
import { ReimbursementRateUpdate } from "./ReimbursementRateUpdate";
import type { IJobRecord, ISNSEventHandler } from "./types";

export const snsEventHandlers: ISNSEventHandler[] = [
  BulkOperation,
  ExpensesExports,
  new ReimbursementRateUpdate(),
  ExpensesStatusChange,
  new ImportListItems(),
  new ImportUsers(),
  new UsersExport(),
  new ImportMapping(),
  new ImportCostCenters(),
  new MappingRuleItemsExport(),
  new ExportVirtualCards(),
  ...bulkSnsEventHandlers,
];

export class SNSService extends MicroService {
  params: any;

  constructor(packageJSON: any, params?: any) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event, lambdaContext: ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    const isRedirected = await Utils.redirectEvent(ctx, event);

    if (isRedirected) {
      return;
    }

    const snsRecord = event.Records[0].Sns;
    const message = JSON.parse(snsRecord.Message);
    ctx.requestID = lambdaContext.invokeid;
    const messageID = snsRecord.MessageId;
    if (messageID) {
      ctx.requestID = messageID;
    }
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
      orgID: message.key,
    } as any;

    const topicArn = snsRecord.TopicArn;
    ctx.logger.verbose("Jobs SNS message topic arn:", { topicArn });

    let jobRecords: IJobRecord[] = [];
    if (_.includes(topicArn, "eventbus-job-")) {
      ctx.logger.verbose("Job event arrived, check whether we need to run next operation");

      const jobID: string = message.data.ID || message.data.key;
      jobRecords = await JobUtils.getJobsById(ctx, jobID);
      if (!jobRecords || jobRecords.length === 0) {
        ctx.logger.warn("Job corresponding to received SNS event doesn't exist", {
          jobID,
          snsMessage: snsRecord.Message,
        });
        return;
      }
    }

    try {
      for (const handler of snsEventHandlers) {
        if ((handler.snsTopics || []).some((topic) => _.includes(topicArn, topic))) {
          await handler.handleSNSMessage(ctx, {
            snsMessage: snsRecord.Message,
            message,
            jobRecords,
          });
        }
      }
      ctx.logger.verbose("Success on updating job from EventBus event");
      return;
    } catch (error) {
      ctx.logger.error("Error on updating job from EventBus event", { error });
      // SNS Events should not return error
      return;
    }
  }
}
