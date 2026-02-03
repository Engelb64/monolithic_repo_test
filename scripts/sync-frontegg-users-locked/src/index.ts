import type { IContext, IUser, IUserEventData, IUserWithData } from "@core/common";
import type { ILogger } from "@core/logger";
import { UserUtilities } from "@core/users/src/service/utils";

import { FronteggData } from "./classes/FronteggData";
import { IOUtils } from "./classes/IOUtils";
import { OrganizationMap } from "./classes/OrganizationMap";
import { setupDependencies } from "./dependencies";
import { inputSchema } from "./schemas";

async function initOrganizationMap(orgIDs: string[], fronteggData: FronteggData, logger: ILogger) {
  const organizationMap = new OrganizationMap();
  for (const orgID of orgIDs) {
    const fronteggUsers = await fronteggData.getUsers(orgID);
    for (const fronteggUser of fronteggUsers) {
      if (fronteggUser.metadata) {
        const metadataOrgs = Object.keys(fronteggUser.metadata);
        for (const metadataOrg of metadataOrgs) {
          const userID = fronteggUser.metadata[metadataOrg] ?? "not-defined";
          organizationMap.getMapForOrgID(metadataOrg).set(userID, !fronteggUser.isEnabled);
        }
      } else {
        logger.warn(`WARN - No metadata for user ${JSON.stringify(fronteggUser)}`);
      }
    }
  }
  return organizationMap;
}

async function getUserProjections(
  ctx: IContext,
  orgID: string,
  fronteggUserStatusMap: Map<string, boolean>,
): Promise<IUser[]> {
  const usersSnapshots = (await UserUtilities.getUsersByOrgID(ctx, {
    orgID,
    includeArchived: true,
    returnObject: false,
    useID: false,
    sortField: undefined,
    sortDirection: undefined,
    offset: undefined,
    limit: undefined,
  })) as IUserWithData[];
  //
  const userIDsSet = new Set(fronteggUserStatusMap.keys());
  const expectedLength = userIDsSet.size;
  const filteredUsersSnapshots = usersSnapshots.filter((user: IUserWithData) =>
    userIDsSet.delete(user.ID),
  );
  const userProjections = await UserUtilities.getAllUserProjections(
    orgID,
    filteredUsersSnapshots,
    ctx,
  );
  if (userProjections.length === expectedLength) {
    ctx.logger.info(
      `${orgID}: usersSnapshots: ${usersSnapshots.length} - userProjections: ${userProjections.length}}`,
    );
  } else {
    ctx.logger.warn(
      `Mismatch length ${orgID}: - userProjections: ${userProjections.length} - OrgIdMap : ${expectedLength} (usersSnapshots: ${usersSnapshots.length})`,
    );
  }
  return userProjections;
}

function getEventsForProjections(
  userProjections: IUser[],
  fronteggUserStatusMap: Map<string, boolean>,
): IUserEventData[] {
  const events: IUserEventData[] = [];
  for (const user of userProjections) {
    const isFronteggLocked = fronteggUserStatusMap.get(user.ID);
    if (!fronteggUserStatusMap.has(user.ID)) {
      console.log(`Cannot found value for ${user.ID} - ${isFronteggLocked} `);
    }
    if (Boolean(user.isFronteggLocked) !== isFronteggLocked) {
      events.push({
        orgID: user.orgID,
        loginID: user.loginID,
        ID: user.ID,
        isFronteggLocked,
      });
    }
  }
  return events;
}

const main = async (): Promise<void> => {
  const scriptInput = inputSchema.parse(IOUtils.getInputJson());
  const { fronteggClient, ctx } = setupDependencies(scriptInput);
  const fronteggData = new FronteggData(fronteggClient, scriptInput.env);

  const orgIDs = Array.isArray(scriptInput.orgIDs)
    ? scriptInput.orgIDs
    : await fronteggData.getOrganizations();

  const organizationMap = await initOrganizationMap(orgIDs, fronteggData, ctx.logger);

  const events: Record<string, IUserEventData[]> = {};
  for (const orgID of organizationMap.getOrgIDs()) {
    ctx.logger.info(`Fetching data from AWS for orgID ${orgID}`);
    const fronteggUserStatusMap = organizationMap.getMapForOrgID(orgID);
    const userProjections = await getUserProjections(ctx, orgID, fronteggUserStatusMap);
    const eventsForProjections = getEventsForProjections(userProjections, fronteggUserStatusMap);
    if (eventsForProjections.length > 0) {
      events[orgID] = eventsForProjections;
    }
    ctx.logger.info(
      `After processing ${userProjections.length} records on orgID ${orgID}, ${eventsForProjections.length} events were added`,
    );
  }
  if (scriptInput.dryRun) {
    ctx.logger.info("DRY RUN: the events to add would have been these");
    console.log(JSON.stringify(events, undefined, 2));
  } else {
    ctx.logger.info(`About to write the events into the DB - ${Object.keys(events).length}`);
    for (const orgID of Object.keys(events)) {
      ctx.logger.info(`Processing org ${orgID}, with ${events[orgID]?.length} events`);
      for (const event of events[orgID]!) {
        const addedEvent = await UserUtilities.addUserEvent(ctx, {
          param: event,
          eventType: "update",
          skipEvent: false,
        });
        ctx.logger.info(
          `Added event for isFronteggLocked status ${JSON.stringify({ event: addedEvent }, undefined, 2)}`,
        );
      }
    }
  }
  ctx.logger.info("Finished!");
};

void main();
