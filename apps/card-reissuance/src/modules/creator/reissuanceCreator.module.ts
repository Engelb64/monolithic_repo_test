import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import {
  AppLogger,
  CardsModule,
  ContextDto,
  OrganizationsModule,
  SQSClientService,
  UsersModule,
} from "@core/nestjs-shared";
import { ComdataAPINest } from "@core/processor-client";

import { ReissuanceModule } from "../reissuance/reissuance.module";
import { ReissuanceRepository } from "../reissuance/reissuance.repository";
import { ReissuanceService } from "../reissuance/reissuance.service";
import { ReissuanceCreatorService } from "./reissuanceCreator.service";

@Module({
  imports: [ReissuanceModule, OrganizationsModule, CardsModule, UsersModule],
  providers: [
    ReissuanceService,
    ReissuanceCreatorService,
    ReissuanceRepository,
    SQSClientService,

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
  exports: [ReissuanceCreatorService],
})
export class ReissuanceCreatorModule {}
