import { Injectable } from "@nestjs/common";
import { SQSEvent } from "aws-lambda";

import { ApiResponse } from "@core/common";
import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { ReissuanceService } from "../reissuance/reissuance.service";

@Injectable()
export class ReissuanceCreatorService {
  constructor(
    private readonly reissuanceService: ReissuanceService,
    private readonly logger: AppLogger,
  ) {}

  async handleEvent(ctx: ContextDto, event: SQSEvent): Promise<ApiResponse> {
    this.logger.verbose(ctx, "sqs event received", { event });

    const [record] = event.Records;

    this.logger.verbose(ctx, "parsing message from Record", { record });
    const { body: message } = JSON.parse(record!.body);

    if (message.action === "create") {
      const { orgID, cardProgramID } = message.params;

      const data = await this.reissuanceService.prepareNewEntity(ctx, {
        cardProgramID,
        orgID,
      });

      await this.reissuanceService.addEntity(ctx, data);
      this.logger.verbose(ctx, "processed add program", { data });
      return ApiResponse.created(data);
    } else {
      this.logger.verbose(ctx, "an unhandled operation was received, skipping", { record });
      return ApiResponse.notImplemented();
    }
  }
}
