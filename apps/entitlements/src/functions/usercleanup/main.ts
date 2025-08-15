import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";
import { z } from "zod";

import type { ILogger } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { getLogger } from "../../../../users/src/default-approver/cmd/common";
import { AppModule } from "../../modules/app.module";
import { UserModule } from "../../modules/user/user.module";
import { UserService } from "../../modules/user/user.service";

const MessageDataSchema = z.object({
  data: z.object({
    record: z.object({
      deletedAt: z.string(),
      orgID: z.string(),
      roleID: z.string(),
    }),
  }),
  changedFields: z.array(z.string()),
});

export const handler = async (event: SQSEvent, context: Context) => {
  const logger: ILogger = getLogger();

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

    recordCtx.user = {
      ID: "EntitlementsService",
      loginID: "entitlements-service@centerid.com",
    } as any;

    await userService.deleteRoleUsers(
      recordCtx,
      message.data.record.orgID,
      message.data.record.roleID,
    );
  });

  await Promise.all(eventMap);
  await app.close();
};
