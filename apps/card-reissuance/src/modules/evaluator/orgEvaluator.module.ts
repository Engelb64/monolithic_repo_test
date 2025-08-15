import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import {
  AppLogger,
  CardsModule,
  ContextDto,
  OrganizationsModule,
  SQSClientService,
  UsersModule,
} from "@core/nestjs-shared";
import { ComdataAPINest } from "@core/processor-client";

import { ReissuanceRepository } from "../reissuance/reissuance.repository";
import { ReissuanceService } from "../reissuance/reissuance.service";
import { OrgEvaluatorService } from "./orgEvaluator.service";

@Module({
  imports: [OrganizationsModule, CardsModule, UsersModule],
  providers: [
    ReissuanceService,
    ReissuanceRepository,
    OrgEvaluatorService,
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
  exports: [OrgEvaluatorService, "FEATURE_FLAGS"],
})
export class OrgEvaluatorModule {}
