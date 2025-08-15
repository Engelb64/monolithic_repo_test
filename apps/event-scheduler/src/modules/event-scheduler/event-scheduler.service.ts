import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as aws from "aws-sdk";
import type { CreateScheduleInput, DeleteScheduleInput } from "aws-sdk/clients/scheduler";

import { DateTime } from "@core/common";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import { CreateScheduledEventDto } from "./dto/create-scheduled-event.dto";
import {
  ScheduledEventSchema,
  ScheduledEventsRepository,
  ScheduledEventStatus,
} from "./event-scheduler.repository";

const SCHEDULE_EXPRESSION_TIME_ZONE = "America/Chicago";
const FLEXIBLE_TIME_WINDOW_MODE = "OFF";

export type TargetLambda = {
  arn: string;
  dlqArn: string;
  roleArn: string;
};

@Injectable()
export class EventSchedulerService {
  private readonly eventBridgeScheduleClient: aws.Scheduler;
  private readonly targetLambda: TargetLambda;
  constructor(
    private readonly logger: AppLogger,
    private readonly configService: ConfigService,
    private readonly scheduledEventsRepository: ScheduledEventsRepository,
    private readonly lambdaService: LambdaService,
  ) {
    this.eventBridgeScheduleClient = new aws.Scheduler();
    const arn = this.configService.get<string>("QUEUE_ARN") ?? "";
    const roleArn = this.configService.get<string>("QUEUE_ROLE_ARN") ?? "";
    const dlqArn = this.configService.get<string>("DLQ_ARN") ?? "";

    this.targetLambda = { arn, dlqArn, roleArn };
  }

  public async getAllSchedulesForEntityByOrgId({
    ctx,
    entityName,
    orgId,
  }: {
    ctx: ContextDto;
    entityName: string;
    orgId: string;
  }): Promise<ScheduledEventSchema[]> {
    return await this.scheduledEventsRepository.getAllForEntityByOrgId(ctx, orgId, entityName);
  }

  public async scheduleEvent({ ctx, event }: { ctx: ContextDto; event: CreateScheduledEventDto }) {
    const createScheduleInput = this.buildScheduleInput(ctx, event);
    await this.eventBridgeScheduleClient.createSchedule(createScheduleInput).promise();
    this.logger.info(ctx, "schedule created with name: ", {
      scheduleName: createScheduleInput.Name,
    });

    return await this.scheduledEventsRepository.create({
      ctx,
      event,
      name: createScheduleInput.Name,
    });
  }

  public async scheduleManyEvents({
    ctx,
    events,
  }: {
    ctx: ContextDto;
    events: CreateScheduledEventDto[];
  }) {
    return await Promise.allSettled(events.map((event) => this.scheduleEvent({ ctx, event })));
  }

  public async updateScheduleEvent({
    ctx,
    event,
  }: {
    ctx: ContextDto;
    event: CreateScheduledEventDto;
  }): Promise<void> {
    const { createdAt } = await this.getRecordAndValidateStatus(
      ctx,
      this.getIdentifiersFromEvent(event),
    );

    const updateScheduleInput = this.buildScheduleInput(ctx, event);
    await this.eventBridgeScheduleClient.updateSchedule(updateScheduleInput).promise();
    this.logger.info(ctx, "schedule updated with name: ", {
      scheduleName: updateScheduleInput.Name,
    });

    await this.scheduledEventsRepository.update({
      ctx,
      createdAt,
      event,
      name: updateScheduleInput.Name,
    });
  }

  public async deleteEventSchedule({
    ctx,
    entityId,
    entityName,
    eventId,
  }: {
    ctx: ContextDto;
    entityId: string;
    entityName: string;
    eventId: string;
  }) {
    const eventRecord = await this.getRecordAndValidateStatus(ctx, {
      entityName,
      entityId,
      eventId,
    });

    const { createdAt, event: stringifiedEvent } = eventRecord;
    const event = stringifiedEvent && (JSON.parse(stringifiedEvent) as CreateScheduledEventDto);
    if (!event) {
      throw new Error("An event record was not found");
    }
    const deleteScheduleInput: DeleteScheduleInput = {
      Name: `${entityName}-${eventId}`,
    };
    await this.eventBridgeScheduleClient.deleteSchedule(deleteScheduleInput).promise();
    this.logger.info(ctx, "schedule deleted with name: ", {
      scheduleName: deleteScheduleInput.Name,
    });

    return await this.scheduledEventsRepository.update({
      ctx,
      createdAt,
      event,
      name: deleteScheduleInput.Name,
      status: ScheduledEventStatus.deleted,
    });
  }

  public async deleteManyScheduleEvents({
    ctx,
    events,
  }: {
    ctx: ContextDto;
    events: CreateScheduledEventDto[];
  }) {
    return await Promise.allSettled(
      events.map(async (event) => {
        return await this.deleteEventSchedule({ ctx, ...this.getIdentifiersFromEvent(event) });
      }),
    );
  }

  async deleteAllPendingSchedulesForEntityByEntityId({
    ctx,
    entityName,
    entityId,
  }: {
    ctx: ContextDto;
    entityId: string;
    entityName: string;
  }) {
    const schedules = await this.scheduledEventsRepository.getAllForEntityNameAndId({
      orgId: ctx.user.orgID,
      entityId,
      entityName,
    });

    const pendingScheduledEvents = schedules
      .filter(({ status }) => status === ScheduledEventStatus.pending)
      .map(({ event }) => JSON.parse(event) as CreateScheduledEventDto);

    return await this.deleteManyScheduleEvents({ ctx, events: pendingScheduledEvents });
  }

  public async handleScheduledEvent(
    ctx: ContextDto,
    payload: { event: CreateScheduledEventDto; user: any },
  ): Promise<void> {
    const { event, user } = payload;
    ctx.user = user;
    this.logger.info(ctx, "Received scheduled event", {
      ctx,
      payload,
    });
    const { createdAt } = await this.getRecordAndValidateStatus(
      ctx,
      this.getIdentifiersFromEvent(event),
    );
    const {
      entityName,
      eventId,
      targetService,
      targetResourcePath: resourcePath,
      targetHttpMethod: httpMethod,
      payload: body,
    } = event;

    this.logger.info(ctx, "Invoking lambda with payload", {
      targetService,
      resourcePath,
      httpMethod,
      body,
    });

    try {
      const response: Record<string, any> = await this.lambdaService.invokeLambda(
        ctx,
        targetService,
        {
          httpMethod,
          resourcePath,
          body,
          queryParams: ctx.user?.roles.includes("CR") ? { orgid: body.orgID as string } : {},
        },
      );
      this.logger.info(ctx, "Lambda invoked with response", { event, response });
      if (response?.statusCode >= 400) {
        this.logger.error(ctx, "Lambda invocation failed with status code", { event, response });
        throw new Error(`Lambda invocation failed with status code ${response.statusCode}`);
      }
    } catch (error) {
      this.logger.error(ctx, "Error invoking lambda", { event, error });
      throw error;
    }
    try {
      await this.scheduledEventsRepository.update({
        createdAt,
        ctx,
        event,
        name: `${entityName}-${eventId}`,
        status: ScheduledEventStatus.complete,
      });
      this.logger.info(ctx, "Updated schedule record to completed", { event });
    } catch (error) {
      this.logger.error(ctx, "Error updating schedule record to completed", { event, error });
      throw error;
    }
  }

  public async testEventExecution({
    ctx,
    event,
  }: {
    ctx: ContextDto;
    event: CreateScheduledEventDto;
  }): Promise<void> {
    const createScheduleInput = this.buildScheduleInput(ctx, event, true);
    await this.eventBridgeScheduleClient.createSchedule(createScheduleInput).promise();
    this.logger.info(ctx, "Test schedule created with name: ", {
      scheduleName: createScheduleInput.Name,
      targetLambda: this.targetLambda,
    });

    await this.scheduledEventsRepository.create({ ctx, event, name: createScheduleInput.Name });
  }

  public async getEventsByEffectiveDate({
    ctx,
    effectiveDate,
    entityName,
    status,
  }: {
    ctx: ContextDto;
    effectiveDate: string;
    entityName: string;
    status: string;
  }): Promise<ScheduledEventSchema[]> {
    return await this.scheduledEventsRepository.getByStatusAndEffectiveDate({
      ctx,
      entityName,
      status,
      effectiveDate,
    });
  }

  private buildScheduleInput(
    ctx: ContextDto,
    event: CreateScheduledEventDto,
    isTest?: boolean,
  ): CreateScheduleInput {
    const { effectiveDate, entityName, eventId } = event;
    const { arn, dlqArn, roleArn } = this.targetLambda;

    const target: aws.Scheduler.Target = {
      Arn: arn,
      Input: JSON.stringify({ event, user: ctx.user }),
      RoleArn: roleArn,
      DeadLetterConfig: { Arn: dlqArn },
    };

    const scheduleName = `${entityName}-${eventId}`;
    const flexibleTimeWindow = { Mode: FLEXIBLE_TIME_WINDOW_MODE };

    const scheduleDateTimeCST = isTest
      ? DateTime.now().plus({ minutes: 1 }).setZone(SCHEDULE_EXPRESSION_TIME_ZONE)
      : DateTime.fromFormat(String(effectiveDate), "yyyy-MM-dd", {
          zone: SCHEDULE_EXPRESSION_TIME_ZONE,
        });

    const scheduleExpression = `at(${
      scheduleDateTimeCST.toISO({ includeOffset: false }).split(".")?.[0]
    })`;

    return {
      Name: scheduleName,
      ScheduleExpression: scheduleExpression,
      ScheduleExpressionTimezone: SCHEDULE_EXPRESSION_TIME_ZONE,
      FlexibleTimeWindow: flexibleTimeWindow,
      Target: target,
    };
  }

  private async getRecordAndValidateStatus(
    ctx: ContextDto,
    {
      entityId,
      entityName,
      eventId,
    }: {
      entityId: string;
      entityName: string;
      eventId: string;
    },
  ) {
    const orgID = ctx.user?.orgID;
    if (!orgID) {
      throw new Error("An orgID is required to retrieve an event");
    }
    const { Item: item } = await this.scheduledEventsRepository.get(ctx, {
      entityName,
      entityId,
      eventId,
      orgID: ctx.user?.orgID,
    });
    if (
      !item?.status ||
      item?.status === ScheduledEventStatus.deleted ||
      item?.status === ScheduledEventStatus.complete
    ) {
      const message =
        "The scheduled event does not exist or is not in a valid state to be modified";
      this.logger.error(ctx, message, { entityName, entityId, eventId, item });
      throw new Error(message);
    }

    return item;
  }

  private getIdentifiersFromEvent({ entityName, entityId, eventId }: CreateScheduledEventDto) {
    return { entityName, entityId, eventId };
  }
}
