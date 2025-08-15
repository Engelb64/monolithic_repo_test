import { Inject, Injectable } from "@nestjs/common";
import { SQSEvent } from "aws-lambda";

import { ApiResponse, CardReissuanceReminders, CIDError, Time } from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { AppLogger, ContextDto, SQSClientService } from "@core/nestjs-shared";

import {
  CARD_REISSUANCE_COMMUNICATIONS,
  getChronoTrigger,
  IReminderTypeConfig,
} from "../../consts";
import timeline from "../../consts/timeline.json";
import { ReissuanceDto } from "../reissuance/dto/reissuance.dto";
import { ReissuanceService } from "../reissuance/reissuance.service";

@Injectable()
export class OrgEvaluatorService {
  constructor(
    private readonly logger: AppLogger, // private readonly sqsClient: SQSClientService,
    @Inject("FEATURE_FLAGS")
    private readonly featureFlags: () => LaunchDarklyClient,
    private readonly reissuanceService: ReissuanceService,
    private readonly sqsClient: SQSClientService,
  ) {}

  async handleEvent(ctx: ContextDto, event: SQSEvent): Promise<ApiResponse> {
    this.logger.info(ctx, "Processing event", { event });

    this.logger.verbose(ctx, "parsing message from Record", { event });
    const today = Time.now();
    const parsedDate = Time.parseDateTime(today);
    if (!parsedDate) {
      throw new Error("Failed to parse date");
    }
    const startOfProcessDays = getChronoTrigger({
      config: timeline as unknown as IReminderTypeConfig,
      reminder: CardReissuanceReminders.EVENT_START_CARD_REISSUANCE_PROCESS,
      defaultVal: 150,
    });
    const dayIn150Days = parsedDate
      .plus({ days: startOfProcessDays as number })
      .toFormat("yyyy-MM-dd");
    const params = { startdate: today.slice(0, 10), enddate: dayIn150Days };
    this.logger.verbose(ctx, "params to get: card programs data", { params });

    let cardReissuanceData: ReissuanceDto[] = [];
    try {
      cardReissuanceData = await this.reissuanceService.getAllEntitiesByDateRange(ctx, params); //addDays(150).substring(0,10)});
      this.logger.verbose(ctx, "response: card programs data", { cardReissuanceData });
    } catch (error) {
      this.logger.error(ctx, "Error fetching card programs data", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError("Error in fetching card programs data");
    }

    for (const data of cardReissuanceData ?? []) {
      const { orgID } = data;
      try {
        const releaseCardReissuanceEnabled = await this.featureFlags().getFlagValue(
          {
            organization: { key: orgID },
          },
          "release-card-reissuance-backend",
        );
        if (releaseCardReissuanceEnabled) {
          this.logger.verbose(ctx, "Card reissuance is enabled for this organization", {
            orgID,
          });
          await this.sendSqsMessage(ctx, data);
        } else {
          this.logger.verbose(ctx, "Card reissuance is not enabled for this organization", {
            orgID,
          });
        }
      } catch (error) {
        this.logger.error(ctx, "Error fetching feature flag", {
          error: CIDError.exposeErrorProperties(error),
        });
        throw new Error("Error fetching feature flag");
      }
    }

    return ApiResponse.ok("Event processed successfully");
  }

  async sendSqsMessage(ctx: ContextDto, message: object) {
    try {
      await this.sqsClient.send(message, CARD_REISSUANCE_COMMUNICATIONS);
    } catch (error) {
      this.logger.error(ctx, "Error sending message for receipt generation", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.serverError("Error in sending message to SQS");
    }
  }
}
