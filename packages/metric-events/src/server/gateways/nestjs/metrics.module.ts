import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { getMetricEventsEndpoint } from "../../utils";
import { MetricsInterceptor } from "./metrics.interceptor";
import { MetricsService } from "./metrics.service";
import { TransportProvider } from "./metrics.transport";

@Global()
@Module({
  providers: [
    TransportProvider,
    {
      provide: MetricsService,
      inject: [ConfigService, TransportProvider],
      useFactory: async (configService: ConfigService, transportProvider: TransportProvider) => {
        const apiKey = configService.get<string>("METRICS_API_KEY");
        if (!apiKey) {
          // Swagger generation during prebuild process instantiates the app and does not provide the API key.
          // This is a workaround to prevent prebuild from failing.
          return null;
        }

        const service = new MetricsService();
        const env = configService.get<string>("TSID_ENVIRONMENT", "stage");

        await service.load({
          client: {
            apiKey,
            configuration: {
              serverUrl: getMetricEventsEndpoint(env),
              transportProvider,
            },
          },
        }).promise;

        return service;
      },
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
  exports: [MetricsService],
})
export class MetricsModule {}
