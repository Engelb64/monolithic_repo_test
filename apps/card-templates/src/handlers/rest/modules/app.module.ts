import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import {
  AppLoggerModule,
  CardsModule,
  OrganizationsModule,
  SQSClientService,
} from "@core/nestjs-shared";

import { TemplatesModule } from "./templates/templates.module";
import { TemplatesRepository } from "./templates/templates.repository";
import { TemplatesService } from "./templates/templates.service";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("card-templates"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    OrganizationsModule,
    CardsModule,
    TemplatesModule,
  ],
  providers: [TemplatesService, TemplatesRepository, SQSClientService],
})
export class AppModule {}
