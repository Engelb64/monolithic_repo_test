import { DynamicModule, ForwardReference, Module, Type } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MetricsModule } from "@core/metric-events/src/server/gateways/nestjs";
import {
  AppLogger,
  CardsModule,
  ContextDto,
  DynamoDbModule,
  OrganizationsModule,
  SQSClientService,
} from "@core/nestjs-shared";
import { ComdataAPINest } from "@core/processor-client";

import { TemplatesController } from "./templates.controller";
import { TemplatesRepository } from "./templates.repository";
import { TemplatesService } from "./templates.service";

@Module({
  imports: [DynamoDbModule.forRoot(), CardsModule, OrganizationsModule, MetricsModule],
  controllers: [TemplatesController],
  providers: [
    TemplatesService,
    TemplatesRepository,
    SQSClientService,
    {
      provide: "FEATURE_FLAGS",
      useFactory: (configService: ConfigService) => () => {
        return new LaunchDarklyClient({
          sdkKey: configService.get<string>("FEATURE_FLAGS_SDK_KEY"),
        });
      },
      inject: [ConfigService],
    },
    {
      provide: "COMDATA_API",
      useFactory: (configService: ConfigService, logger: AppLogger) => (ctx: ContextDto) => {
        return new ComdataAPINest({
          ctx,
          logger,
          env: configService.get<string>("CID_DB_ENV"),
        });
      },
      inject: [ConfigService, AppLogger],
    },
  ],
  exports: ["COMDATA_API", "FEATURE_FLAGS"],
})
export class TemplatesModule {
  static OrganizationsModule:
    | Type<any>
    | DynamicModule
    | Promise<DynamicModule>
    | ForwardReference<any>;
}
