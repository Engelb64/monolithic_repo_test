import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";
import axios from "axios";

import type { ICardProgramInstance } from "@core/cards-sdk";
import type { IOrganization } from "@core/center-sdk";
import { RoleCode, Utils } from "@core/common";
import { MongoInstance, toMongoUUID } from "@core/mongo";

let migrationParams: Record<string, any>;
try {
  migrationParams = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
} catch (err) {
  console.error("Please provide input.json file with configuration.");
  throw err;
}

let mongoInstance: MongoInstance;

const getMongo = (ctx): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");
  mongoInstance.setCtx(ctx);

  return mongoInstance;
};

const getUrl = (orgId: string) => {
  const envUrl =
    migrationParams.env === "prod"
      ? "https://api.centercard.com"
      : "https://stage2-api.centercard.com";
  return `${envUrl}/card-reissuance/v3.0?orgid=${orgId}`;
};

export type IOrganizationDB = {
  _id: string;
} & IOrganization;

const main = async () => {
  await Utils.wait(100);
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  process.env.TSID_ENVIRONMENT = migrationParams.env;

  const ctx = getCtxMock(true);
  ctx.alias = "stable";

  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];

  ctx.params!.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;

  mongoInstance = getMongo(ctx);

  const orgsCollection = await mongoInstance.getCollection("Organization");
  const orgsCursor = orgsCollection.find<IOrganizationDB>({
    "cardPrograms.0": { $exists: true },
  });

  const orgs = await orgsCursor.toArray();

  let orgsUpdated = 0;
  let orgsToUpdate = 0;

  for await (const org of orgs) {
    try {
      const orgId = org._id.toString();
      const cardPrograms: ICardProgramInstance[] = [];
      let isUpdateNeeded = false;
      for await (const cardProgram of org.cardPrograms) {
        const regex = /^[QA]-\d{3}\|[A-Z]{5}$/;
        if (regex.test(cardProgram.ID)) {
          try {
            fileLogger.logger(
              `Create card program ${JSON.stringify({
                org,
                cardProgramID: cardProgram.ID,
              })}`,
            );

            const response = await axios.post<{ expirationYYMM: string }>(
              getUrl(orgId),
              {
                orgID: orgId,
                cardProgramID: cardProgram.ID,
              },
              {
                headers: {
                  Authorization: `Bearer ${migrationParams.token}`,
                },
              },
            );

            const management = response.data;
            fileLogger.logger(`management ${JSON.stringify(management)}`);
            cardPrograms.push({ ...cardProgram, expirationYYMM: management.expirationYYMM });
            isUpdateNeeded = true;
          } catch (err) {
            fileLogger.logger(
              `Failed to card program ${cardProgram.ID} ${JSON.stringify(err, null, 4)}`,
            );
            cardPrograms.push(cardProgram);
          }
        } else {
          cardPrograms.push(cardProgram);
        }
      }

      if (isUpdateNeeded) {
        orgsToUpdate = orgsToUpdate + 1;
        fileLogger.logger(`Update org ${JSON.stringify(org)}`);
        await orgsCollection.updateOne({ _id: toMongoUUID(org._id) }, { $set: { cardPrograms } });
        orgsUpdated++;
      }
    } catch (err) {
      fileLogger.logger(
        `Failed to process org = ${JSON.stringify(org._id)} ${JSON.stringify(err, null, 4)}`,
      );
    }
  }

  fileLogger.logger(`Finished ${orgsUpdated}/${orgsToUpdate}/${orgs.length}`);
  await MongoInstance.close();
};

void main();
