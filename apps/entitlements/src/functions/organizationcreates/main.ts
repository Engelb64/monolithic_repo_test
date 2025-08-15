import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";
import { RolesModule } from "src/modules/roles/roles.module";
import { RolesService } from "src/modules/roles/roles.service";

import { ILogger } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { getLogger } from "../../../../users/src/default-approver/cmd/common";
import { AppModule } from "../../modules/app.module";

function isOrganizationCreationEvent(messageData: any): boolean {
  return (
    messageData.entityType === "organization" &&
    messageData.eventType === "upsert" &&
    !messageData.changes
  );
}

export const handler = async (event: SQSEvent, context: Context) => {
  const logger: ILogger = getLogger();
  logger.info("Processing organization events", {
    recordCount: event.Records.length,
  });

  const app = await NestFactory.create(AppModule);
  const rolesService = await app.select(RolesModule).resolve(RolesService);

  const eventMap = event.Records.map(async (record) => {
    try {
      let json: Record<"Message", string>;
      try {
        json = JSON.parse(record.body);
      } catch (e) {
        logger.error("Failed to parse SQS message body", { body: record.body, error: e });
        throw e;
      }

      let messageData: any;
      try {
        messageData = JSON.parse(json.Message);
      } catch (e) {
        logger.error("Failed to parse event Message", { message: json.Message, error: e });
        throw e;
      }

      logger.verbose("Processing message", { messageData });

      if (isOrganizationCreationEvent(messageData)) {
        const orgID = messageData.key;
        const orgName = messageData.data?.name;

        logger.info(`Processing new organization creation for ${orgName}`, { orgID });

        const recordCtx = createContext({ event, context });

        recordCtx.user = recordCtx.user || {};
        recordCtx.user.orgID = orgID;

        const roles = await rolesService.createFMAndPreCannedRoles(recordCtx);

        logger.info(`Successfully created ${roles.length} predefined roles for org ${orgName}`, {
          orgID,
        });
      }
    } catch (error) {
      logger.error("Error processing organization event record", {
        error,
        record,
      });
      throw error;
    }
  });

  await Promise.all(eventMap);
  await app.close();

  return {
    statusCode: 200,
    body: JSON.stringify({
      message: "Organization events processed successfully",
      recordsProcessed: event.Records.length,
    }),
  };
};
