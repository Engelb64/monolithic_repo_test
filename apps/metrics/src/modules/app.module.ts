import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { AppLoggerModule } from "@core/nestjs-shared";

import { AmplitudeModule } from "./amplitude/amplitude.module";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("metrics"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    AmplitudeModule,
  ],
})
export class AppModule {}
