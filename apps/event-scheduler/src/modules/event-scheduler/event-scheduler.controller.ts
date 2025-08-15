/* eslint-disable max-params */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { AppLogger, AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import { CreateScheduledEventDto } from "./dto/create-scheduled-event.dto";
import { EventSchedulerService } from "./event-scheduler.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("event-scheduler")
@Controller({ path: "/v3.0/schedule" })
export class EventSchedulerController {
  constructor(
    private readonly logger: AppLogger,
    private readonly eventSchedulerService: EventSchedulerService,
  ) {}

  @ApiOperation({
    description: "Creates a scheduled event",
    summary: "Creates a scheduled event",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "A scheduled event has been created",
  })
  @Post(":entityName/:entityId/:eventId")
  @HttpCode(201)
  async createScheduledEvent(
    @ContextDecorator() ctx: ContextDto,
    @Param("entityName") entityName: string,
    @Param("enitityId") entityId: string,
    @Param("eventId") eventId: string,
    @Body() event: CreateScheduledEventDto,
  ) {
    this.logger.info(ctx, "createScheduledEvent received", {
      event,
      entityName,
      entityId,
      eventId,
    });
    return await this.eventSchedulerService.scheduleEvent({
      ctx,
      event,
    });
  }

  @ApiOperation({
    description: "Updates a scheduled event",
    summary: "Updates a scheduled event",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "A scheduled event has been updated",
  })
  @Put(":entityName/:entityId/:eventId")
  @HttpCode(200)
  async updateScheduledEvent(
    @ContextDecorator() ctx: ContextDto,
    @Param("entityName") entityName: string,
    @Param("enitityId") entityId: string,
    @Param("eventId") eventId: string,
    @Body() event: CreateScheduledEventDto,
  ) {
    this.logger.info(ctx, "createScheduledEvent received", {
      event,
      entityName,
      entityId,
      eventId,
    });
    await this.eventSchedulerService.updateScheduleEvent({
      ctx,
      event,
    });
  }

  @ApiOperation({
    description: "Deletes a scheduled event",
    summary: "Deletes a scheduled event",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "A scheduled event has been updated",
  })
  @Delete(":entityName/:entityId/:eventId")
  @HttpCode(200)
  async deleteEventSchedule(
    @ContextDecorator() ctx: ContextDto,
    @Param("entityName") entityName: string,
    @Param("entityId") entityId: string,
    @Param("eventId") eventId: string,
  ) {
    this.logger.info(ctx, "createScheduledEvent received", { entityName, entityId, eventId });
    await this.eventSchedulerService.deleteEventSchedule({
      ctx,
      entityName,
      entityId,
      eventId,
    });
  }

  @ApiOperation({
    description: "Test event execution immediately",
    summary: "Test event execution",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "The event has been executed immediately for testing purposes",
  })
  @Post("/test")
  @HttpCode(200)
  async testEventExecution(
    @ContextDecorator() ctx: ContextDto,
    @Body() event: CreateScheduledEventDto,
  ): Promise<any> {
    this.logger.info(ctx, "testEventExecution received", { event });
    await this.eventSchedulerService.testEventExecution({
      ctx,
      event,
    });
  }

  @ApiOperation({
    description: "Schedules multiple events",
    summary: "Schedules multiple events",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Multiple events have been scheduled",
    isArray: true,
  })
  @Post("/batch")
  @HttpCode(200)
  async scheduleManyEvents(
    @ContextDecorator() ctx: ContextDto,
    @Body() events: CreateScheduledEventDto[],
  ) {
    this.logger.info(ctx, "scheduleManyEvents received", { events });
    return await this.eventSchedulerService.scheduleManyEvents({
      ctx,
      events,
    });
  }

  @ApiOperation({
    description: "Deletes multiple events",
    summary: "Deletes multiple events",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Multiple events have been deleted",
    isArray: true,
  })
  @Delete("/batch")
  @HttpCode(200)
  async deleteManyEvents(
    @ContextDecorator() ctx: ContextDto,
    @Body() events: CreateScheduledEventDto[],
  ) {
    this.logger.info(ctx, "deleteManyEvents received", { events });
    return await this.eventSchedulerService.deleteManyScheduleEvents({
      ctx,
      events,
    });
  }

  @ApiOperation({
    description: "Retrieves multiple event schedule records based on entity name and orgId",
    summary: "Retrieves multiple event schedule records based on entity name and orgId",
  })
  @ApiParam({
    name: "entityName",
    description: "the name of the entity for which to retrieve schedules",
    required: true,
    enum: ["cards"],
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Multiple events have been found for a given entity within an org",
    isArray: true,
    type: CreateScheduledEventDto,
  })
  @Get("/entity/:entityName")
  @HttpCode(200)
  async getAllSchedulesForEntityByOrgId(
    @ContextDecorator() ctx: ContextDto,
    @Param("entityName") entityName: string,
  ) {
    this.logger.info(ctx, "getAllSchedulesForEntityByOrgId received", { ctx, entityName });
    return await this.eventSchedulerService.getAllSchedulesForEntityByOrgId({
      ctx,
      orgId: ctx.user.orgID,
      entityName,
    });
  }

  @ApiOperation({
    description: "Deletes all pending schedules for an entity by entity ID",
    summary: "Deletes all pending schedules for an entity by entity ID",
  })
  @ApiParam({
    name: "entityName",
    description: "the name of the entity for which to retrieve an id's schedules for deletion",
    required: true,
    enum: ["cards"],
    type: String,
  })
  @ApiParam({
    name: "entityId",
    description:
      "the id of the record within the provided entity for which to delete all pending schedules",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Multiple events have been deleted",
    isArray: true,
  })
  @Delete("/:entityName/:entityId")
  @HttpCode(200)
  async deleteAllPendingSchedulesForEntityByEntityId(
    @ContextDecorator() ctx: ContextDto,
    @Param("entityName") entityName: string,
    @Param("entityId") entityId: string,
  ) {
    this.logger.info(ctx, "deleteAllPendingSchedulesForEntityByEntityId received", {
      ctx,
      entityName,
      entityId,
    });
    return await this.eventSchedulerService.deleteAllPendingSchedulesForEntityByEntityId({
      ctx,
      entityId,
      entityName,
    });
  }

  @ApiOperation({
    description: "Get all scheduled events based on a status and effective date",
    summary: "Get all scheduled events based on a status and effective date",
  })
  @ApiParam({
    name: "entityName",
    description: "The entity for which to retrieve schedules",
    required: true,
    enum: ["card"],
    type: String,
  })
  @ApiParam({
    name: "status",
    description: "The current status of the scheduled events to filter by",
    required: true,
    type: String,
  })
  @ApiParam({
    name: "effectiveDate",
    description: "The date on which the schedule should execute",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "a set of records were retrieved",
    isArray: true,
  })
  @Get("/:entityName/status/:status/effectiveDate/:effectiveDate")
  @HttpCode(200)
  async getSchedulesByStatusAndEffectiveDate(
    @ContextDecorator() ctx: ContextDto,
    @Param("effectiveDate") effectiveDate: string,
    @Param("entityName") entityName: string,
    @Param("status") status: string,
  ) {
    this.logger.info(ctx, "getSchedulesByStatusAndEffectiveDate received", {
      ctx,
      status,
      effectiveDate,
      entityName,
    });
    return await this.eventSchedulerService.getEventsByEffectiveDate({
      ctx,
      entityName,
      status,
      effectiveDate,
    });
  }
}
