import { NestFactory } from "@nestjs/core";
import type { Context, SQSEvent } from "aws-lambda";
import { RolesModule } from "src/modules/roles/roles.module";
import { RolesService } from "src/modules/roles/roles.service";

import { ILogger } from "@core/logger";
import { createContext } from "@core/nestjs-shared/src/context/utils";

import { getLogger } from "../../../../users/src/default-approver/cmd/common";
import { AppModule } from "../../modules/app.module";

export const handler = async (event: SQSEvent, context: Context) => {
  const logger: ILogger = getLogger();
  const app = await NestFactory.create(AppModule);
  const rolesService = await app.select(RolesModule).resolve(RolesService);

  const eventMap = event.Records.map(async (record) => {
    let json: Record<"Message", string>;
    try {
      json = JSON.parse(record.body);
    } catch (e) {
      logger.error("Failed to parse event", { event, e });
      throw e;
    }

    let jsonMessage: any;
    try {
      jsonMessage = JSON.parse(json.Message);
    } catch (e) {
      logger.error("Failed to parse event Message", { json, e });
      throw e;
    }

    logger.verbose("message: ", jsonMessage);

    const {
      key: orgID,
      data: { ID: costCenterID, name: newCostCenterName, archived },
    } = jsonMessage;

    const recordCtx = createContext({ event, context });

    await rolesService.updateCostCenter({
      ctx: recordCtx,
      orgID,
      costCenterID,
      newName: newCostCenterName,
      archived,
    });
  });

  await Promise.all(eventMap);
  await app.close();
};
