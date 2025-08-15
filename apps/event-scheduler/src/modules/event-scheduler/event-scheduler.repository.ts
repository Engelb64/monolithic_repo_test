import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { AppLogger, ContextDto, DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared";

import { CreateScheduledEventDto } from "./dto/create-scheduled-event.dto";

export const ScheduledEventStatus = {
  complete: "COMPLETE",
  deleted: "DELETED",
  pending: "PENDING",
} as const;

export type TScheduledEventStatus =
  (typeof ScheduledEventStatus)[keyof typeof ScheduledEventStatus];

export type ScheduledEventKeys = {
  "GSI1-PK": string;
  "GSI1-SK": string;
  "GSI2-PK": string;
  "GSI2-SK": string;
  PK: string;
  SK: string;
};

export type PrimaryKeyBuilderInput = {
  entityId: string;
  entityName: string;
  eventId: string;
  orgID: string;
};

export type KeyBuilderInput = PrimaryKeyBuilderInput & {
  effectiveDate: string;
  eventType: string;
  status: TScheduledEventStatus;
  createdAt?: string;
};

export type UpdateScheduledEventInput = {
  createdAt: string;
  ctx: ContextDto;
  event: CreateScheduledEventDto;
  name: string;
  status?: TScheduledEventStatus;
};

export type ScheduledEventSchema = ScheduledEventKeys & {
  createdAt: string;
  effectiveDate: string;
  event: string;
  modifiedAt: string;
  name: string;
  status: TScheduledEventStatus;
};

export type CreateScheduledEventInput = {
  ctx: ContextDto;
  event: CreateScheduledEventDto;
  name: string;
};

@Injectable()
export class ScheduledEventsRepository {
  public readonly table: ReturnType<typeof this.initTable>;
  public readonly entity: ReturnType<typeof this.initEntity>;

  constructor(
    @Inject(DYNAMO_DB_DOCUMENT_CLIENT)
    private readonly dynamoDbDocumentClient: DynamoDBDocumentClient,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger,
  ) {
    this.table = this.initTable();
    this.entity = this.initEntity();
  }

  async create({ ctx, event, name }: CreateScheduledEventInput) {
    const { effectiveDate, eventType, entityId, entityName, eventId } = event;
    const orgID = ctx.user.orgID ?? event.orgID;
    if (!orgID) {
      throw new Error("An orgID is required to schedule an event");
    }
    const keys = this.buildKeys({
      orgID,
      effectiveDate,
      entityId,
      entityName,
      eventId,
      eventType,
      status: ScheduledEventStatus.pending,
    });

    const record = {
      ...keys,
      status: ScheduledEventStatus.pending,
      effectiveDate,
      name,
      createdBy: ctx.user.ID,
      event: JSON.stringify(event),
    };
    this.logger.info(ctx, "Creating scheduled event record", { record });
    await this.entity.put<Omit<ScheduledEventSchema, "createdAt" | "modifiedAt">>(record, {
      conditions: { attr: "SK", exists: false },
    });
    return {
      effectiveDate,
      entityId,
      entityName,
      eventId,
      eventType,
      status: ScheduledEventStatus.pending,
    };
  }

  async update({
    ctx,
    event,
    createdAt,
    name,
    status = ScheduledEventStatus.pending,
  }: UpdateScheduledEventInput) {
    const { effectiveDate, eventType, entityId, entityName, eventId } = event;
    const orgID = ctx.user.orgID ?? event.orgID;
    if (!orgID) {
      throw new Error("An orgID is required to schedule an event");
    }
    const keys = this.buildKeys({
      createdAt,
      effectiveDate,
      entityId,
      entityName,
      eventId,
      eventType,
      orgID,
      status,
    });

    const record = {
      ...keys,
      name,
      status,
      event: JSON.stringify(event),
      createdAt,
      createdBy: ctx.user.ID,
      orgID,
    };
    await this.entity.put(record, {
      conditions: [
        { attr: "status", ne: ScheduledEventStatus.complete },
        { attr: "status", ne: ScheduledEventStatus.deleted },
      ],
    });

    return {
      effectiveDate,
      entityId,
      entityName,
      eventId,
      eventType,
      status,
      orgID,
    };
  }

  async get(ctx: ContextDto, { entityId, entityName, eventId, orgID }: PrimaryKeyBuilderInput) {
    const keys = this.buildPrimaryKey({ orgID, entityName, entityId, eventId });
    this.logger.info(ctx, "Getting scheduled event record", { keys });
    return await this.entity.get(keys);
  }

  async getAllForEntityByOrgId(
    ctx: ContextDto,
    orgId: string,
    entityName: string,
  ): Promise<ScheduledEventSchema[]> {
    const PK = `ORG#${orgId}`;
    const skPrefix = `ENTITY#${entityName}`;
    const response = await this.table.query<ScheduledEventSchema>(PK, {
      beginsWith: skPrefix,
    });
    return response.Items ?? [];
  }

  async getAllForEntityNameAndId({
    entityId,
    entityName,
    orgId,
  }: {
    entityId: string;
    entityName: string;
    orgId: string;
  }): Promise<ScheduledEventSchema[]> {
    const PK = `ORG#${orgId}`;
    const skPrefix = `ENTITY#${entityName}#ENTITYID#${entityId}`;
    const response = await this.table.query<ScheduledEventSchema>(PK, {
      beginsWith: skPrefix,
    });
    return response.Items ?? [];
  }

  async getByStatusAndEffectiveDate({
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
    const PK = `ENTITY#${entityName}`;
    const skPrefix = `STATUS#${status}#EFFECTIVEDATE#${effectiveDate}`;
    this.logger.info(ctx, "Getting scheduled events by status and effective date", {
      PK,
      skPrefix,
    });
    const response = await this.table.scan<ScheduledEventSchema>({
      index: "GSI2",
      filters: [
        { attr: "GSI2-PK", eq: PK },
        { attr: "GSI2-SK", beginsWith: skPrefix },
      ],
    });

    return response.Items ?? [];
  }

  private initTable() {
    const env = this.configService.get<string>("CID_DB_ENV")!;
    const tableName = `event-scheduler-scheduled-events_${env}`;
    return new Table({
      name: tableName,
      partitionKey: "PK",
      sortKey: "SK",
      entityField: "entityType",
      indexes: {
        GSI1: {
          partitionKey: "GSI1-PK",
          sortKey: "GSI1-SK",
        },
        GSI2: {
          partitionKey: "GSI2-PK",
          sortKey: "GSI2-SK",
        },
      },
      attributes: {
        PK: "string",
        SK: "string",
        name: "string",
        "GSI1-PK": "string",
        "GSI1-SK": "string",
        "GSI2-PK": "string",
        "GSI2-SK": "string",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "SCHEDULED_EVENT",
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        "GSI1-PK": { type: "string" },
        "GSI1-SK": { type: "string" },
        "GSI2-PK": { type: "string" },
        "GSI2-SK": { type: "string" },
        name: { type: "string" },
        status: { type: "string" },
        effectiveDate: { type: "string" },
        event: { type: "string" },
        orgID: { type: "string" },
        createdBy: { type: "string" },
      },
      created: "createdAt",
      createdAlias: "createdAt",
      modified: "modifiedAt",
      modifiedAlias: "modifiedAt",
      typeAlias: "entityType",
      table: this.table,
    } as const);
  }

  private buildKeys({
    createdAt,
    effectiveDate,
    entityId,
    entityName,
    eventId,
    eventType,
    orgID,
    status,
  }: KeyBuilderInput): ScheduledEventKeys {
    return {
      ...this.buildPrimaryKey({ orgID, entityName, entityId, eventId }),
      "GSI1-PK": `ORG#${orgID}`,
      "GSI1-SK": `ENTITY#${entityName}#STATUS#${status}#TYPE#${eventType}#EFFECTIVEDATE#${effectiveDate}#CREATEDAT#${
        createdAt ?? new Date().toISOString()
      }#ENTITYID#${entityId}#EVENTID#${eventId}`,
      "GSI2-PK": `ENTITY#${entityName}`,
      "GSI2-SK": `STATUS#${status}#EFFECTIVEDATE#${effectiveDate}#TYPE#${eventType}`,
    };
  }

  private buildPrimaryKey({ orgID, entityName, entityId, eventId }: PrimaryKeyBuilderInput): {
    PK: string;
    SK: string;
  } {
    return {
      PK: `ORG#${orgID}`,
      SK: `ENTITY#${entityName}#ENTITYID#${entityId}#EVENTID#${eventId}`,
    };
  }
}
