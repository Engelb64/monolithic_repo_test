import { PassThrough, pipeline, Readable } from "stream";
import { promisify } from "util";
import type { S3 } from "aws-sdk";
import { DocumentClient } from "aws-sdk/clients/dynamodb";
import { stringify } from "csv-stringify";

import type { ICard } from "@core/cards-sdk";
import { ApiResponse, AWSUtils, Time, Utils, type Api, type IContext } from "@core/common";
import { Validators } from "@core/service";

import { JobUtils } from "../jobUtils";
import { JobStatus, ScheduledJobType, type IJobRecord } from "../types";
import type { StartExportVirtualCardsEvent } from "../VirtualCardsExportStarter";
import JobRecordHandler, { type HandleJobInput } from "./JobRecordHandler";

import QueryInput = DocumentClient.QueryInput;

export default class ExportVirtualCards extends JobRecordHandler {
  jobType: ScheduledJobType = ScheduledJobType.exportVirtualCards;

  private cardToCsvEntryMapper = {
    card_token: (card: ICard) => card.cardReferenceID,
    account_code: (card: ICard) => card.comdataID?.accountCode,
    customer_id: (card: ICard) => card.comdataID?.customerID,
    timestamp: (card: ICard) => card.timeStamp,
  };

  async handleJob(ctx: IContext, { jobID, job }: HandleJobInput): Promise<void> {
    try {
      ctx.logger.verbose("Starting export of virtual cards", { job });

      const csvEntries = Readable.from(this.getVirtualCardCsvEntries(ctx));
      const stringifyCsv = stringify({
        header: true,
        columns: Object.keys(this.cardToCsvEntryMapper),
      });
      const { uploadStream, uploadPromise } = this.setupUploadToS3(ctx, jobID, job.data.audience);

      await promisify(pipeline)(csvEntries, stringifyCsv, uploadStream);
      const result = await uploadPromise;

      ctx.logger.verbose("Successfully exported virtual cards", { result });

      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.complete,
        data: result,
      });
    } catch (error) {
      ctx.logger.error("Error while exporting virtual cards", { error });

      await JobRecordHandler.updateJob(ctx, {
        jobID,
        status: JobStatus.failed,
        error,
      });
    }
  }

  private setupUploadToS3(ctx: IContext, jobID: string, audience: string[]) {
    // @ts-expect-error TS18048
    const s3: S3 = new ctx.params.S3({ region: ctx.config.region });
    const passThroughStream = new PassThrough();
    const upload = s3.upload({
      Body: passThroughStream,
      Bucket: `cid-${ctx.env.toLowerCase()}-virtual-cards-export`,
      Key: `virtual-cards-${jobID}.csv`,
      Metadata: {
        audience: audience.join(","),
      },
    });

    return {
      uploadStream: passThroughStream,
      uploadPromise: upload.promise(),
    };
  }

  private async *getVirtualCardCsvEntries(ctx: IContext) {
    const csvEntryColumnMappers = Object.entries(this.cardToCsvEntryMapper);
    const dynamodb = AWSUtils.createDynamoDB(ctx);
    const params: QueryInput = {
      TableName: `Cards_${ctx.env.toLowerCase()}`,
      IndexName: "cardFormat-timeStamp-index",
      KeyConditionExpression: "cardFormat = :cardFormat",
      ExpressionAttributeValues: {
        ":cardFormat": "virtual",
      },
    };

    let lastEvaluatedKey = null;
    do {
      if (lastEvaluatedKey) {
        params.ExclusiveStartKey = lastEvaluatedKey;
      }

      const result = await dynamodb.query(params).promise();

      // @ts-expect-error TS18048
      for (const csvEntry of result.Items.map((item: ICard) =>
        Object.fromEntries(csvEntryColumnMappers.map(([column, mapper]) => [column, mapper(item)])),
      )) {
        yield csvEntry;
      }

      // @ts-expect-error TS2322
      lastEvaluatedKey = result.LastEvaluatedKey;
    } while (lastEvaluatedKey);
  }

  private static async startExport(audience: string[], ctx: IContext): Promise<string> {
    const key = Utils.newID();

    const jobRecord: IJobRecord = {
      orgID: ctx.user.orgID,
      timeStamp: Time.now(),
      key,
      childJobKey: key,
      status: JobStatus.pending,
      type: ScheduledJobType.exportVirtualCards,
      subType: ScheduledJobType.exportVirtualCards,
      // @ts-expect-error TS2322
      requestID: ctx.requestID,
      data: {
        audience,
      },
      // @ts-expect-error TS2322
      compositeKey: null,
    };

    ctx.logger.verbose(`Saving job record: ${jobRecord.key}`, { jobRecord });

    await JobUtils.persistJob(jobRecord, ctx);

    return key;
  }

  static async startExportViaApi(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const requestBody = request.requestBody ?? {
      audience: [],
    };

    const [error] = Validators.SchemaValidator.validate(
      requestBody,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.StartVirtualCardsExportRequest,
    );

    if (error) {
      throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
    }

    const key = await ExportVirtualCards.startExport(requestBody.audience ?? [], ctx);

    return ApiResponse.accepted(key);
  }

  static async startExportViaEvent(
    event: StartExportVirtualCardsEvent,
    ctx: IContext,
  ): Promise<void> {
    const audience = event.data?.audience ?? [];

    await ExportVirtualCards.startExport(audience, ctx);
  }

  static getStatus(jobRecord: IJobRecord): ApiResponse {
    return ApiResponse.ok({
      ID: jobRecord.key,
      status: jobRecord.status,
      error: JSON.stringify(jobRecord.error),
    });
  }
}
