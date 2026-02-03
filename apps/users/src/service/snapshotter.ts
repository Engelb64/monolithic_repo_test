import _ from "lodash";
import moment from "moment";

import {
  CIDError,
  EmailStatus,
  RoleCode,
  UserAdapter,
  Utils,
  type IContext,
  type IUser,
  type IUserCostCenter,
  type IUserWithData,
} from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import { getDBClient, isRetryableError, type IDBEventItem } from "@core/dynamodb";
import { Trace } from "@core/logger";
import { ApiResponse } from "@core/service";

import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import { Cognito } from "./cognito";
import { USERS_TABLE } from "./Types";
import { UserProjector } from "./userProjector";
import { LOOK_BACK_WINDOW_SECONDS, UserUtilities } from "./utils";

type ProjectAndPersistSnapshotInput = {
  event: IDBEventItem;
  orgID: string;
  userID: string;
};

export default class Snapshotter {
  static async handleDiscreteEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    ctx.user.orgID = event.key;

    const entityType = event.entityType?.toLowerCase();
    const userID = UserProjector.getUserIDFromEvent(ctx, event, entityType);
    if (!userID) {
      throw new Error("Could not find user ID on event");
    }

    await Utils.retry(
      async () => {
        const snapshot = await UserUtilities.getUserSnapshot(userID, ctx);
        const transformedSnapshot = UserAdapter.transformUser(snapshot);
        const projector = new UserProjector(ctx);
        await projector.project(transformedSnapshot, [event]);

        if (projector.updateCommand) {
          const updateParams = projector.updateCommand;

          const db = getDBClient(ctx);
          try {
            let updatedUser: IUserWithData;
            if (updateParams.append) {
              const key = updateParams.append;
              const saveParam = transformedSnapshot[key];
              const newParam = updateParams.data[key];
              const mergedParam = _.uniq([...saveParam, ...newParam]);
              updatedUser = {
                ...transformedSnapshot,
                data: {
                  ...transformedSnapshot,
                  [key]: mergedParam,
                },
              };
            } else {
              updatedUser = {
                ...transformedSnapshot,
                data: {
                  ...transformedSnapshot,
                  ...updateParams.data,
                },
              };
            }
            updatedUser = UserAdapter.transformRecord(updatedUser);
            await db.write({
              tableName: USERS_TABLE,
              itemToPut: updatedUser,
              conditions: { timeStamp: transformedSnapshot.timeStamp },
            });
            ctx.logger.verbose(
              `Successfully updated snapshot for user ${userID} by discrete update`,
            );
          } catch (error) {
            ctx.logger.error(`Failed discrete update snapshot for user ${userID}`, { error });
          }
        } else if (projector.updateCommand != null) {
          ctx.logger.warn(
            `Failed to update snapshot for user ${userID}, no update command for event`,
            event,
          );
        }
      },
      (ex) => isRetryableError(ex),
    );
  }

  static async handleEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    ctx.logger.verbose(
      `user event ${event.eventType} received, going to update snapshot`,
      event.data,
    );
    const entityType = event.entityType?.toLowerCase();
    const eventType = event.eventType?.toLowerCase();
    const orgID = event.key;
    const userID = UserProjector.getUserIDFromEvent(ctx, event, entityType);

    if (!orgID) {
      throw new Error(`orgID not found on event of type ${entityType}:${eventType}`);
    }

    ctx.user.orgID = orgID;

    switch (entityType) {
      case "costcenter":
        switch (eventType) {
          case "rename":
            return Snapshotter.renameUsersCostCenter(event, orgID, ctx);
        }
        break;
      case "user":
        switch (eventType) {
          case "update": {
            //This section left here for backwards compatibility to unblock existing users
            if (event.data?.changes?.includes("loginRestricted")) {
              const loginRestricted = event.data?.loginRestricted;
              if (!loginRestricted) {
                ctx.logger.verbose(
                  `loginRestricted property is changed to ${loginRestricted} in ${entityType}.${eventType} event. Unblocking user ${event.data?.loginID} in Cognito...`,
                );
                await Cognito.unblockUser(event.data.loginID, ctx);
              } else {
                ctx.logger.verbose(
                  `loginRestricted property is changed to ${loginRestricted} in ${entityType}.${eventType} event. Blocking user ${event.data?.loginID} in Cognito...`,
                );
                await Cognito.blockUser(event.data.loginID, ctx);
              }
            }
          }
        }
    }

    const handled = await UserUtilities.handleExternalEvent(ctx, {
      orgID,
      entityType,
      eventType,
      event,
    });

    if (handled && !userID) {
      return;
    }

    if (
      !userID &&
      entityType === "rule" &&
      !["expenses.approval.setApprover.default", "expenses.approval.setApprover.default"].includes(
        event.data?.type,
      )
    ) {
      ctx.logger.verbose("Don't need handle the event");
      return;
    }

    if (!userID) {
      const err = `Unsupported event or user ID not found on event of type ${entityType}:${eventType}`;
      ctx.logger.error(err);
      throw err;
    }

    try {
      const response = await Snapshotter.projectAndPersistSnapshot(ctx, {
        event,
        orgID,
        userID,
      }); // Use the final user state after snapshot update, not just the event data

      // Sync with Frontegg when archived or loginRestricted changes
      if (
        response.changes?.some((change: string) => ["archived", "loginRestricted"].includes(change))
      ) {
        try {
          const fronteggEnabled = await ctx.params?.featureFlags?.getFlagValue(
            {
              organization: { key: orgID },
              user: { key: userID },
            },
            "release-frontegg-integration",
          );

          if (fronteggEnabled && response.user) {
            const authProviderUserManagement =
              await AuthProviderUserManagementServiceFactory.create(ctx, response.user);

            // Check the final user state (after event is applied) to determine if should disable
            // User should be disabled if archived OR loginRestricted is true
            const shouldDisable =
              response.user.archived === true || response.user.loginRestricted === true;

            // disableUser/enableUser handle multi-entity correctly:
            // - disableUser only disables for the specific org if user is active in other orgs
            // - enableUser enables globally and adds user to the org
            await (shouldDisable
              ? authProviderUserManagement.disableUser({
                  email: response.user.loginID,
                  orgID,
                  orgUserID: response.user.ID,
                })
              : authProviderUserManagement.enableUser({
                  email: response.user.loginID,
                  orgID,
                  orgUserID: response.user.ID,
                }));

            ctx.logger.verbose(
              `Synced user ${shouldDisable ? "disable" : "enable"} to Frontegg via snapshotter`,
              { userID: response.user.ID, email: response.user.loginID },
            );
          }
        } catch (error) {
          // Report to Datadog for monitoring even though we don't throw
          // This is a critical sync operation that needs visibility
          const exposedError = CIDError.exposeErrorProperties(error);
          Trace.exception(exposedError, {
            extra: {
              userID,
              email: response.user?.loginID,
              orgID,
            },
          });

          ctx.logger.error("Failed to sync user enablement with Frontegg in snapshotter", {
            error: exposedError,
            userID,
          });

          // Don't throw or it would stop snapshot processing
        }
      }

      ctx.logger.info(`snapshot updated successfully for user ${userID}`, response);
      if (
        response.user &&
        entityType === "user" &&
        eventType === "update" &&
        response.changes?.includes("billingAddress")
      ) {
        ctx.logger.verbose("syncing billing address and cards billing address for user ", {
          userID,
        });
        const request = Utils.getLambdaServiceRequest(
          "cards",
          3,
          0,
          "GET",
          "/v3.0/syncbillingaddress",
          ctx,
        );
        request.queryParams = { userid: response.user.ID };

        await request.send().catch((err) => {
          ctx.logger.warn(
            `Fail to sync user(${response.user.ID}) billing address and cards billing address. `,
            err,
          );
          return null;
        });
      }

      if (response.changes?.includes("loginDecommissioned") && response.user.loginID) {
        // Sync the organization list to the auth provider
        const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(
          ctx,
          response.user,
        );
        await authProviderUserManagement.syncUserOrganizations(response.user.loginID);
      }
    } catch (err) {
      ctx.logger.error(`Failed to update snapshot for user with ID ${userID}`, { error: err });
      throw err;
    }
  }

  static async handlePostUserCreateEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    ctx.logger.verbose(
      `user event ${event.eventType} received, going to validate email`,
      event.data,
    );
    const entityType = event.entityType?.toLowerCase();
    const orgID = event.key;
    const userID = UserProjector.getUserIDFromEvent(ctx, event, entityType);

    if (orgID) {
      ctx.user.orgID = orgID;
    }
    if (!userID) throw new Error("Could not find userID on event");

    if (!UserUtilities.isSupportUser(event.data)) {
      const oldRoles = ctx.user?.roles || [];
      ctx.user.roles = [RoleCode.CR];
      await UserUtilities.updateUserSanctionStatus(ctx, userID, SanctionStatus.Screened);
      ctx.user.roles = oldRoles;
    }

    const { emailStatus, loginID, ID, emailVerified } = event.data;
    let updateEvent: IDBEventItem | null = null;
    if (emailStatus === EmailStatus.uncheck) {
      const newEmailStatus = await UserUtilities.validateEmailAddress(ctx, loginID);

      ctx.logger.verbose(`validateEmailAddress for ${loginID}`, {
        emailStatus,
        newEmailStatus,
      });

      // If the emailStatus has changed then synthesize an event to change it
      // To simplify the scope of this fix this event is not written to the EventStore
      // We only create this event so we can use the handleDiscreteEvent which itself is a hack...
      if (newEmailStatus !== emailStatus) {
        updateEvent = {
          key: event.key,
          timeStamp: new Date().toISOString(),
          alias: event.alias,
          entityType: "user",
          eventType: "setEmailStatus",
          data: {
            ID,
            emailStatus: newEmailStatus,
          },
        };
      }
    } else {
      ctx.logger.verbose(`skipping validateEmailAddress for ${loginID}`, { emailStatus });
    }

    if (!emailVerified) {
      try {
        const userToWelcome = _.omit(event.data, "emailStatus") as IUser;

        ctx.logger.verbose("calling UserUtilities.sendWelcomeEmailToUser with", userToWelcome);

        const result = await UserUtilities.sendWelcomeEmailToUser(ctx, userToWelcome);

        ctx.logger.verbose(`Welcome email sent to ${userToWelcome.loginID}`, result);
      } catch (err) {
        ctx.logger.error(`Failed to send welcome email to ${loginID}`, { error: err });
      }
    }

    if (updateEvent) {
      try {
        await Snapshotter.handleDiscreteEvent(updateEvent, ctx);
        ctx.logger.verbose(`snapshot updated successfully for user ${userID}`, updateEvent.data);
      } catch (err) {
        ctx.logger.error(`Failed to update snapshot for user with ID ${userID}`, { error: err });
        throw err;
      }
    }
  }

  static async projectAndPersistSnapshot(
    ctx: IContext,
    { event, orgID, userID }: ProjectAndPersistSnapshotInput,
  ) {
    ctx.logger.info("in project snapshot; going to fetch user from db", userID);
    let changes: string[] = [];
    const user = await Utils.retry(
      async () => {
        const response = await UserUtilities.getUserProjection(ctx, {
          orgID,
          userID,
          updateSnapshot: false,
        });

        ctx.logger.info("user projection response with timeStamp: ", response);
        if (!response?.user) {
          throw ApiResponse.notFound();
        }
        changes = Snapshotter.getChanges(response.user, event.data);
        const projector: UserProjector = new UserProjector(ctx);
        const projected = (await projector.project(structuredClone(response.user), [
          event,
        ])) as IUser;

        ctx.logger.info("going to persist projection in db...", projected);
        const oldTimeStamp =
          event.eventType !== "create" && event.entityType !== "user"
            ? response.timeStamp
            : undefined;

        return await UserUtilities.updateUserSnapshot(ctx, projected, oldTimeStamp);
      },
      (ex) => isRetryableError(ex),
    );
    return { user, changes };
  }

  static getChanges(oldUser: IUser, newUser: IUser): any {
    const changes: string[] = [];
    for (const key in newUser) {
      if (JSON.stringify(oldUser[key]) !== JSON.stringify(newUser[key])) {
        changes.push(key);
      }
    }
    return changes;
  }

  static async renameUsersCostCenter(
    event: IDBEventItem,
    orgID: string,
    ctx: IContext,
  ): Promise<void> {
    const costCenterID = event.data.ID;

    try {
      const from = moment.utc().subtract(LOOK_BACK_WINDOW_SECONDS, "seconds").toISOString();

      const projector = new UserProjector(ctx);
      const users: IUserWithData[] = [];
      let userSnapshots = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: true,
        returnObject: false,
        useID: false,
      })) as IUserWithData[];
      userSnapshots = UserAdapter.transformUsers(userSnapshots);
      const userIDs = userSnapshots
        .filter((snapshot) => {
          const user: IUser = snapshot;
          return user.costCenters?.some((costCenter) => costCenter.ID === costCenterID);
        })
        .map((snapshot) => snapshot.ID);

      const userMap = _.keyBy(userSnapshots, "key");

      for (const userID of userIDs) {
        const user = userMap[userID];
        if (user) {
          users.push(user);
        }
      }

      const events = await UserUtilities.getEventsSince(orgID, from, ctx);
      for (const snapshot of users) {
        let isFirstTry = true;
        await Utils.retry(
          async () => {
            let lastUserSnapshot = snapshot;
            if (!isFirstTry && lastUserSnapshot.key) {
              lastUserSnapshot = await UserUtilities.getUserSnapshot(lastUserSnapshot.key, ctx);
            }

            lastUserSnapshot = UserAdapter.transformUser(lastUserSnapshot);
            const user: IUser = lastUserSnapshot;
            const userEvents = UserProjector.filterEventsByUserID(ctx, events, user.ID);
            const userProjection = await projector.project(user, userEvents);
            const { data } = event;

            if (typeof data.name === "string") {
              const { costCenters } = userProjection;
              if (costCenters) {
                const updatedCostCenter = _.find(costCenters, (cc) => cc.ID === data.ID);
                if (updatedCostCenter) {
                  updatedCostCenter.name = data.name;
                }
              }

              const { defaultCostCenter, insightsViewerOf } = userProjection;
              if (defaultCostCenter && defaultCostCenter.ID === data.ID) {
                defaultCostCenter.name = data.name;
              }

              if (insightsViewerOf) {
                const insightsViewerOfCostCenters = (insightsViewerOf as any)
                  .costCenters as IUserCostCenter[];
                if (insightsViewerOfCostCenters) {
                  const insightsViewerOfCostCenter = _.find(
                    insightsViewerOfCostCenters,
                    (cc) => cc.ID === data.ID,
                  );
                  if (insightsViewerOfCostCenter) {
                    insightsViewerOfCostCenter.name = data.name;
                  }
                }
              }
            }

            let userRecord = {
              data: userProjection,
              timeStamp: new Date().toISOString(),
              key: userProjection.ID,
              orgID: userProjection.orgID,
              loginID: userProjection.loginID,
            } as IUserWithData;
            userRecord = UserAdapter.transformRecord(userRecord);
            isFirstTry = false;
            await getDBClient(ctx).write({
              tableName: USERS_TABLE,
              itemToPut: userRecord,
              conditions: { timeStamp: lastUserSnapshot.timeStamp },
            });
          },
          (ex) => isRetryableError(ex),
        );
      }
    } catch (err) {
      ctx.logger.error("An error occured while updating cost center name on users", { error: err });
    }
  }

  static async updateUsersCostCenter(event: any, ctx: IContext): Promise<void> {
    const { costCenterID, orgID } = event;

    const request = Utils.getLambdaServiceRequest(
      "costcenters",
      3,
      0,
      "GET",
      "/v3.0/{costCenterID}",
      ctx,
    );
    request.pathParams = { costCenterID };
    ctx.user.orgID = orgID;

    const costCenter = await request.send().catch((err) => {
      ctx.logger.warn(`Could not get cost center by costCenterID ${costCenterID}. `, err);
      return null;
    });

    try {
      const from = moment.utc().subtract(LOOK_BACK_WINDOW_SECONDS, "seconds").toISOString();
      const projector = new UserProjector(ctx);
      const users: IUserWithData[] = [];
      let userSnapshots = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: true,
        returnObject: false,
        useID: false,
      })) as IUserWithData[];
      userSnapshots = UserAdapter.transformUsers(userSnapshots);
      const userIDs = userSnapshots
        .filter((snapshot) => {
          const user: IUser = snapshot;
          return (
            user.costCenters?.some((cc) => cc.ID === costCenterID) ||
            costCenter.spenders.includes(user.ID)
          );
        })
        .map((snapshot) => snapshot.ID);

      const userMap = _.keyBy(userSnapshots, "key");

      for (const userID of userIDs) {
        const user = userMap[userID];
        if (user) {
          users.push(user);
        }
      }

      const events = await UserUtilities.getEventsSince(orgID, from, ctx);

      for (const snapshot of users) {
        let isFirstTry = true;
        await Utils.retry(
          async () => {
            let lastUserSnapshot = snapshot;
            if (!isFirstTry && lastUserSnapshot.key) {
              lastUserSnapshot = await UserUtilities.getUserSnapshot(lastUserSnapshot.key, ctx);
            }
            lastUserSnapshot = UserAdapter.transformUser(lastUserSnapshot);
            const user = lastUserSnapshot;
            const userEvents = UserProjector.filterEventsByUserID(ctx, events, user.ID);
            const userProjection = await projector.project(user, userEvents);

            if (!userProjection.costCenters) {
              userProjection.costCenters = [];
            }

            if (costCenter.spenders.includes(userProjection.ID)) {
              if (!userProjection.costCenters.some((e) => e.ID === costCenterID)) {
                userProjection.costCenters.push({
                  ID: costCenterID,
                  name: costCenter.name,
                });
              }
            } else {
              const index = userProjection.costCenters.findIndex((e) => e.ID === costCenterID);
              if (index !== -1) {
                userProjection.costCenters.splice(index, 1);
              }
            }

            let userRecord = {
              data: userProjection,
              timeStamp: new Date().toISOString(),
              key: userProjection.ID,
              orgID: userProjection.orgID,
              loginID: userProjection.loginID,
            } as IUserWithData;
            userRecord = UserAdapter.transformRecord(userRecord);
            isFirstTry = false;
            await getDBClient(ctx).write({
              tableName: USERS_TABLE,
              itemToPut: userRecord,
              conditions: { timeStamp: lastUserSnapshot.timeStamp },
            });
          },
          (ex) => isRetryableError(ex),
        );
      }
    } catch (err) {
      ctx.logger.error("An error occurred while updating cost center on users", { error: err });
    }
  }
}
