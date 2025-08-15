import { Module } from "@nestjs/common";

import { DynamoDbModule, LambdaModule, LambdaService } from "@core/nestjs-shared";

import { EventSchedulerController } from "./event-scheduler.controller";
import { ScheduledEventsRepository } from "./event-scheduler.repository";
import { EventSchedulerService } from "./event-scheduler.service";

@Module({
  imports: [DynamoDbModule.forRoot(), LambdaModule],
  controllers: [EventSchedulerController],
  providers: [EventSchedulerService, ScheduledEventsRepository, LambdaService],
})
export class EventSchedulerModule {}
