import fs from "fs";
import { ask } from "@scripts/console";
import { getCtxMock } from "@scripts/mock";
import moment from "moment";

import { RoleCode, Services } from "@core/common";
import { DynamoDBClient, type IAttributeMap, type IDBEventItem } from "@core/dynamodb";
import type { CenterLogger } from "@core/logger";

type IEssentialUserData = {
  ID: string;
  billingAddress: unknown;
  emailAddress: string;
  orgID: string;
  phone: string;
};

type IChange = {
  data: IUserEventData;
  timeStamp: string;
};

type IPatchItem = {
  op: "add" | "replace";
  path: `/${keyof IEssentialUserData}`;
  value: string;
};

type IUserEventData = Partial<IEssentialUserData> & {
  changes?: (keyof IEssentialUserData)[];
  patch?: IPatchItem[];
};

const eventsTableName = "EventStore";

const getEnv = async () => await ask("Environment", "dev");

const run = async (ctx) => {
  console.log("Starting collect users...");

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  const filePath = "./output";
  if (!fs.existsSync(filePath)) {
    fs.mkdirSync(filePath);
  }

  let offset: IAttributeMap | undefined;
  const items: Record<string, IChange> = {};
  let eventPassed = 0;
  do {
    const allEvents = await dbClient.read<IDBEventItem<IUserEventData>>(eventsTableName, {
      indexName: "entityType-entityIDTimeStamp-index",
      key: {
        entityType: "user",
      },
      limit: 10000,
      offset,
    });
    const lastItem = allEvents.at(-1);
    console.log("lastItem", lastItem);
    offset = lastItem
      ? {
          entityType: "user",
          entityIDTimeStamp: `${lastItem.data.ID}|${lastItem.timeStamp}`,
          key: lastItem.key,
          timeStamp: lastItem.timeStamp,
        }
      : undefined;
    eventPassed = eventPassed + allEvents.length;
    console.log(`New offset ${JSON.stringify(offset)}`);
    console.log(
      `===============================================\nGot next ${allEvents.length} events.\nEvents passed ${eventPassed}\nTimestamp of last item ${lastItem?.timeStamp}\n===============================================`,
    );

    for (const event of allEvents) {
      const user = event.data;
      if (
        event.data.ID &&
        event.eventType === "update" &&
        moment(event.timeStamp).isBetween("2023-12-01", "2024-06-14") &&
        user.changes?.includes("billingAddress")
      ) {
        items[event.data.ID] = {
          timeStamp: event.timeStamp,
          data: user,
        };
      }
    }

    fs.writeFile("user-data-changes.json", JSON.stringify(items), "utf8", () =>
      console.log("items updated"),
    );

    console.log(`Found ${Object.keys(items).length} recent changes so far`);
  } while (offset);

  console.log("All users were validated!");
  console.log(`Found ${Object.keys(items).length} recent total changes`);
};

const go = async () => {
  const env: any = await getEnv();
  console.log(env);

  //process.env.CID_LOG_LEVEL = "verbose";
  process.env.TSID_ENVIRONMENT = env;
  const params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtxMock(true, params);
  (ctx.logger as CenterLogger).userInfo.servicename = "scripts-validate-user-data";
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  process.env.DB_ENV = env;
  ctx.alias = "stable";

  return await run(ctx);
};

try {
  const result = await go();
  console.log(result);
} catch (error) {
  console.error(error);
}
