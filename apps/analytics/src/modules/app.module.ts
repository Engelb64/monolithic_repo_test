import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { AppLoggerModule } from "@core/nestjs-shared";

import { InsightsModule } from "./insights/insights.module";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("analytics"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    InsightsModule,
  ],
})
export class AppModule {}
