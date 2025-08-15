import { Event } from "@amplitude/analytics-types";
import { HttpService } from "@nestjs/axios";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SQSEvent } from "aws-lambda";
import { firstValueFrom } from "rxjs";

import { AppLogger, ContextDto } from "@core/nestjs-shared";

export type FilterQueryParams = Record<string, string | string[]>;

@Injectable()
export class AmplitudeService {
  private readonly api_key: string;
  private readonly url: string;
  constructor(
    private readonly logger: AppLogger,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.api_key = this.configService.get<string>("METRICS_API_KEY")!;
    this.url = this.configService.get<string>("AMPLITUDE_URL")!;
  }

  async handleMetricsEventSQSMessage(ctx: ContextDto, event: SQSEvent): Promise<HttpStatus> {
    // prevents linting error until used in implementation
    this.logger.verbose(ctx, "sqs event received", { event });

    await Promise.all(
      event.Records.map(async (record) => {
        // TODO: Validate as an metric event here

        this.logger.info(ctx, "parsing message from Record", { record });
        const body: Event[] = JSON.parse(record.body);

        await firstValueFrom(
          this.httpService.post(this.url, body, {
            headers: {
              "Content-Type": "application/json",
            },
          }),
        );
      }),
    );

    return Promise.resolve(HttpStatus.OK);
  }
}
