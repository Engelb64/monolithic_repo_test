import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";
import { z } from "zod";

import { IUser, RoleCode } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { ILogger } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { getCtxWithBaseValues, getLogger } from "../../../../users/src/default-approver/cmd/common";
import { AppModule } from "../../modules/app.module";
import { SyncUserRolesRequestDto } from "../../modules/user/dto/user.dto";
import { UserModule } from "../../modules/user/user.module";
import { UserService } from "../../modules/user/user.service";

const MessageDataSchema = z.object({
  data: z.object({
    user: z.object({
      ID: z.string(),
      orgID: z.string(),
      firstName: z.string(),
      lastName: z.string(),
      avatarBackgroundColor: z.string().optional(),
      roles: z.array(z.string()),
      archived: z.boolean().optional(),
    }),
  }),
  changedFields: z.array(z.string()),
});

const allowedProperties = {
  firstName: "firstName",
  lastName: "lastName",
  avatarBackgroundColor: "avatarBackgroundColor",
  roles: "roles",
  archived: "archived",
} as const;

export const handler = async (event: SQSEvent, context: Context) => {
  const tableName = "UsersMapping";

  const logger: ILogger = getLogger();
  const ctx = getCtxWithBaseValues(logger);
  const dynamoDbClient = new DynamoDBClient(undefined, ctx);
  const app = await NestFactory.create(AppModule);
  const userService = await app.select(UserModule).resolve(UserService);

  const eventMap = event.Records.map(async (record) => {
    let json: Record<"Message", string>;
    try {
      json = JSON.parse(record.body);
    } catch (e) {
      logger.error("Failed to parse event", { event, e });
      throw e;
    }

    let jsonMessage: unknown;
    try {
      jsonMessage = JSON.parse(json.Message);
    } catch (e) {
      logger.error("Failed to parse event Message", { json, e });
      throw e;
    }
    const message = MessageDataSchema.parse(jsonMessage);

    logger.verbose("message: ", message);

    const recordCtx = createContext({ event, context });

    const userRecord: IUser = await dynamoDbClient.get(tableName, {
      key: message.data.user.ID,
    });

    const changesObject = message.changedFields.reduce(
      (acc, change) => {
        if (Object.values(allowedProperties).includes(change as keyof typeof allowedProperties)) {
          acc[change as keyof typeof allowedProperties] = true;
        }
        return acc;
      },
      {} as Record<keyof typeof allowedProperties, boolean>,
    );

    logger.verbose("changes object: ", changesObject);

    const untrackedRoles = new Set<RoleCode | string>(
      Object.values(RoleCode).filter((rc) => rc != RoleCode.FM),
    );

    const user: SyncUserRolesRequestDto = {
      id: message.data.user.ID,
      orgId: message.data.user.orgID,
      firstName: changesObject[allowedProperties.firstName]
        ? message.data.user.firstName
        : userRecord.firstName,

      lastName: changesObject[allowedProperties.lastName]
        ? message.data.user.lastName
        : userRecord.lastName,

      avatarBackgroundColor: changesObject[allowedProperties.avatarBackgroundColor]
        ? (message.data.user.avatarBackgroundColor ?? null)
        : (userRecord.avatarBackgroundColor ?? null),

      roles: (changesObject[allowedProperties.roles]
        ? message.data.user.roles
        : userRecord.roles
      ).filter((role) => !untrackedRoles.has(role)),

      archived: changesObject[allowedProperties.archived]
        ? message.data.user.archived
        : userRecord.archived,
    };

    await userService.syncUserRoles(recordCtx, user);
  });

  await Promise.all(eventMap);
  await app.close();
};
