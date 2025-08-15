import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import {
  AppLoggerModule,
  CardsModule,
  OrganizationsModule,
  SQSClientService,
  UsersModule,
} from "@core/nestjs-shared";

import { CommunicationsModule } from "./communications/communications.module";
import { ReissuanceCreatorModule } from "./creator/reissuanceCreator.module";
import { OrgEvaluatorModule } from "./evaluator/orgEvaluator.module";
import { ReissuanceModule } from "./reissuance/reissuance.module";
import { ReissuanceRepository } from "./reissuance/reissuance.repository";
import { ReissuanceService } from "./reissuance/reissuance.service";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("card-reissuance"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    CommunicationsModule,
    OrgEvaluatorModule,
    ReissuanceModule,
    ReissuanceCreatorModule,
    OrganizationsModule,
    UsersModule,
    CardsModule,
  ],
  providers: [ReissuanceService, ReissuanceRepository, SQSClientService],
})
export class AppModule {}
