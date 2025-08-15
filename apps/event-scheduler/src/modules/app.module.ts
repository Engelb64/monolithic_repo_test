import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { AppLoggerModule } from "@core/nestjs-shared";

import { EventSchedulerModule } from "./event-scheduler/event-scheduler.module";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("event-scheduler"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    EventSchedulerModule,
  ],
})
export class AppModule {}
