import { Injectable } from "@nestjs/common";
import { SQSEvent } from "aws-lambda";

import { ApiResponse, CIDError, IApiResponse, Utils } from "@core/common";
import { isRetryableError } from "@core/dynamodb/src/DynamoDBClient";
import { AppLogger, SQSClientService, type ContextDto } from "@core/nestjs-shared";

import { RECEIPTS_GENERATOR_QUEUE } from "../consts";
import { DecisionModelService } from "./decision-model.service";
import { DynamoDBService } from "./dynamodb/dynamodb.service";
import { PreprocessorService } from "./preprocessor/preprocessor.service";

@Injectable()
export class SQSMessageHandlerService {
  // disabling max params for constructor
  // eslint-disable-next-line max-params
  constructor(
    private readonly logger: AppLogger,
    private readonly sqsClient: SQSClientService,
    private readonly decisionModel: DecisionModelService,
    private readonly dynamo: DynamoDBService,
    private readonly preprocessor: PreprocessorService,
  ) {}

  public async handleMessage(ctx: ContextDto, event: SQSEvent): Promise<IApiResponse> {
    for (const record of event.Records) {
      try {
        // process Smart Receipt
        const message = JSON.parse(record.body);
        const msg = "summary" in message.body ? message.body.summary : message.body;
        const dataToProcess = msg;

        this.logger.verbose(ctx, "Processing message", { data: dataToProcess });

        const { entity, rules, previousEntity, force } = await this.preprocessor.run(
          ctx,
          dataToProcess,
        );
        this.logger.verbose(ctx, "Running data through data model", {
          data: entity,
        });

        const { canGenerateReceipt } = await this.decisionModel.run(ctx, entity, rules);
        this.logger.verbose(ctx, `Can generate receipt: ${canGenerateReceipt}`, { entity });

        if (entity.hasDisallowedMerchant && entity.nonComplianceReasons?.length === 1) {
          this.logger.info(
            ctx,
            `All IRS requirements are satisfied, except disallowed merchant ${entity.merchant},
             might consider adding it to the whitelist`,
            { entity },
          );
        }

        if (previousEntity?.canGenerateReceipt && !force) {
          this.logger.warn(
            ctx,
            `Previous data can generate receipt.Data will ${
              canGenerateReceipt ? "" : "not"
            } be updated.`,
            {
              entity,
              previousEntity,
            },
          );
        } else {
          this.logger.verbose(ctx, "Can current data generate receipt?", {
            canGenerateReceipt,
            force,
          });
        }
        const hasExistingReceipt = previousEntity?.canGenerateReceipt;
        const shouldGenerateReceipt =
          (canGenerateReceipt && !hasExistingReceipt && !force) || (canGenerateReceipt && force);
        if (shouldGenerateReceipt) {
          try {
            await this.sqsClient.send(entity, RECEIPTS_GENERATOR_QUEUE);
            this.logger.verbose(ctx, "Receipt was sent for generating an image", {
              entity,
            });
          } catch (error) {
            this.logger.error(ctx, "Error sending message for receipt generation", {
              error: CIDError.exposeErrorProperties(error),
            });
            return ApiResponse.serverError(`Error in sending message to SQS: ${message.body}`);
          }
        }
        // store receipt with the reason for non-compliance
        await Utils.retry(
          async () => {
            await this.dynamo.save(ctx, entity);
          },
          (ex) => isRetryableError(ex),
        );
      } catch (error) {
        this.logger.error(ctx, "Error processing receipt", {
          error: CIDError.exposeErrorProperties(error),
          record,
        });
        return ApiResponse.serverError(`Receipt record not processed: ${JSON.stringify(record)}`);
      }
    }
    return ApiResponse.noContent();
  }
}
