import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { AppLoggerModule } from "@core/nestjs-shared";

import { ViewsModule } from "./views/views.module";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("insightsviewconfigurator"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ViewsModule,
  ],
})
export class AppModule {}
