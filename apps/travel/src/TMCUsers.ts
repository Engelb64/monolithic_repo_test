import { get, isBoolean, isEmpty, isNil, set } from "lodash";

import { Users, type IOrganization, type TMCName } from "@core/center-sdk";
import {
  CIDError,
  Utils,
  type IContext,
  type IIntergrationInfo,
  type IUser,
  type IUserEventData,
} from "@core/common";
import type { SQSClient } from "@core/sqs";
import { BaseTMC, PersonaType, UserCreateRequestPersonaEnum } from "@core/tmcs";

import { UserEventStore } from "./EventStore";
import { TMCCostCenters, type TMCCostCenter } from "./TMCCostCenters";
import { TMCOrganizations } from "./TMCOrganizations";

export type TMCUserDLQMessage = {
  data: Partial<IUser>;
  entityType: string;
  eventType: string;
  orgID: string;
};

export type ProcessCostCenterUserChangeData = {
  costCenterID: string;
  org: IOrganization;
  users: ProcessCostCenterUserChangeUsers;
};

export type ProcessCostCenterUserChangeUsers = {
  current: string[];
  remove?: string[];
};

enum SyncTravelArrangersRolesEventENUM {
  UserCreated = "USER_CREATED",
  UserUpdated = "USER_UPDATED",
  CostCenterUpdated = "COST_CENTER_UPDATED",
}

export class TMCUsers {
  static async sendToDLQ({
    userData,
    orgID,
    eventType,
    entityType,
    ctx,
  }: {
    ctx: IContext;
    entityType: string;
    eventType: string;
    orgID: string;
    userData: IUser;
  }) {
    const sqsClient: SQSClient = (ctx as any).params?.TMCUserDLQSQS;
    const message: TMCUserDLQMessage = {
      orgID,
      eventType,
      data: userData,
      entityType,
    };

    await sqsClient.send(message, Utils.newID());
  }

  static async processUserCreate({
    userData,
    userOrg,
    ctx,
    skipEvent = false,
  }: {
    ctx: IContext;
    userData: IUserEventData;
    userOrg: IOrganization;
    skipEvent?: boolean;
  }): Promise<string | undefined> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);

    const centerUserID = userData.ID;

    if (!centerUserID || typeof centerUserID !== "string") {
      throw new CIDError("Invalid centerUserID", {
        cause: "centerUserID is missing or not a string",
      });
    }

    const orgID = userOrg.ID;

    if (!orgTMCName) {
      ctx.logger.error("orgTMCName is missing or did not match enum value", userOrg);
      return;
    }

    // Get default cost center info
    await this.assignCostCenterID({ userData, userOrg, ctx, orgTMCName });

    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);

    this.logGuestWarning(ctx, userData, centerUserID);

    const { ID } = await tmcClient.createUser(userData).catch(async (err) => {
      // Handle specific TMC user creation errors for splits
      if (err.message?.includes("User already exists") || err.message?.includes("Usuario ya existe")) {
        ctx.logger.warn("TMC user already exists, attempting to find existing user", {
          centerUserID,
          orgID,
          error: err.message,
          userEmail: userData.emailAddress
        });
        
        // Try to find existing user by email
        try {
          const existingUser = await tmcClient.getUserByEmail(orgID, userData.emailAddress!);
          if (existingUser?.id) {
            ctx.logger.info("Found existing TMC user", {
              centerUserID,
              tmcUserID: existingUser.id,
              userEmail: userData.emailAddress
            });
            return { ID: existingUser.id };
          }
        } catch (findErr) {
          ctx.logger.warn("Could not find existing user by email", {
            centerUserID,
            userEmail: userData.emailAddress,
            error: findErr
          });
        }
        
        // If we can't find the user, return undefined to continue processing
        return { ID: undefined };
      }
      
      // Log specific error for split expense user creation issues
      if (centerUserID === "67f929dc871446e56e2867ce") {
        ctx.logger.error("Split expense user creation error for specific user", {
          userID: centerUserID,
          error: err,
          orgID,
          orgTMCName,
          userEmail: userData.emailAddress
        });
      }
      
      this.handleTMCError(ctx, "Error creating user from TMC", err);
    });

    ctx.logger.info("TMC user has been created:", { userID: ID });

    // Update integration info and sync user
    await this.updateIntegrationInfo({
      ctx,
      orgID,
      orgTMCName,
      centerUserID,
      userTMCID: ID,
      persona: this.determinePersona(userData.spotnanaPersonaType),
      skipEvent,
    });

    await tmcClient.syncCreatedUser(ID, userData);

    return ID;
  }

  static async processUserFindOrCreate({
    userData,
    userOrg,
    ctx,
    skipEvent = false,
  }: {
    ctx: IContext;
    userData: IUserEventData;
    userOrg: IOrganization;
    skipEvent?: boolean;
  }): Promise<string | undefined> {
    const { tmcOrgID } = TMCCostCenters.getTmcParams(ctx, userOrg);
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);

    const centerUserID = userData.ID;

    if (!centerUserID || typeof centerUserID !== "string") {
      throw new CIDError("Invalid centerUserID", {
        cause: "centerUserID is missing or not a string",
      });
    }

    const orgID = userOrg.ID;

    if (!orgTMCName) return;

    // Get default cost center info
    await this.assignCostCenterID({ userData, userOrg, ctx, orgTMCName });

    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
    this.logGuestWarning(ctx, userData, centerUserID);

    if (!userData?.emailAddress) {
      throw new CIDError("No user email address provided", { cause: "Invalid data" });
    }

    const userProfile = await tmcClient
      .getUserByEmail(tmcOrgID, userData?.emailAddress)
      .catch((err) => {
        return this.handleGetUserError(ctx, err);
      });

    let externalID = userProfile?.id;

    // If no user found, create one
    if (!externalID) {
      const userResponse = await tmcClient.createUser(userData).catch(async (err) => {
        // Handle specific TMC user creation errors for splits
        if (err.message?.includes("User already exists") || err.message?.includes("Usuario ya existe")) {
          ctx.logger.warn("TMC user already exists during findOrCreate, attempting to find existing user", {
            centerUserID,
            orgID,
            error: err.message,
            userEmail: userData.emailAddress
          });
          
          // Try to find existing user by email again
          try {
            const existingUser = await tmcClient.getUserByEmail(tmcOrgID, userData.emailAddress);
            if (existingUser?.id) {
              ctx.logger.info("Found existing TMC user during findOrCreate", {
                centerUserID,
                tmcUserID: existingUser.id,
                userEmail: userData.emailAddress
              });
              return { ID: existingUser.id };
            }
          } catch (findErr) {
            ctx.logger.warn("Could not find existing user by email during findOrCreate", {
              centerUserID,
              userEmail: userData.emailAddress,
              error: findErr
            });
          }
          
          // If we can't find the user, return undefined
          return { ID: undefined };
        }
        
        // Log specific error for split expense user creation issues
        if (centerUserID === "67f929dc871446e56e2867ce") {
          ctx.logger.error("Split expense user creation error for specific user in findOrCreate", {
            userID: centerUserID,
            error: err,
            orgID,
            orgTMCName,
            userEmail: userData.emailAddress
          });
        }
        
        this.handleTMCError(ctx, "Error creating user from TMC", err);
      });

      externalID = userResponse?.ID;
    }

    if (!externalID) {
      throw new CIDError("Failed to retrieve or create user in TMC", {
        cause: "externalID is undefined",
      });
    }

    // Update integration info and sync user
    await this.updateIntegrationInfo({
      ctx,
      orgID,
      orgTMCName,
      centerUserID,
      userTMCID: externalID,
      persona: this.determinePersona(userData.spotnanaPersonaType),
      skipEvent,
    });

    await tmcClient.syncCreatedUser(externalID, userData);

    return externalID;
  }

  private static async assignCostCenterID({
    ctx,
    orgTMCName,
    userData,
    userOrg,
  }: {
    ctx: IContext;
    orgTMCName: TMCName;
    userData: IUserEventData;
    userOrg: IOrganization;
  }): Promise<void> {
    if (!!userData?.tmcCostCenterID || !userData?.defaultCostCenter) return;

    try {
      const orgID = userOrg.ID;

      const tmcCostCenterID = await TMCCostCenters.getTMCCostCenterID({
        costCenterID: userData.defaultCostCenter.ID,
        orgID,
        tmcName: orgTMCName,
        ctx,
      });
      if (tmcCostCenterID) {
        set(userData, "tmcCostCenterID", tmcCostCenterID);
      } else {
        ctx.logger.error("Error getting default costCenter external ID", {
          costCenterID: userData.defaultCostCenter.ID ?? "<undefined>",
          userID: userData.ID,
        });
      }
    } catch (err) {
      ctx.logger.error("Error getting default costCenter ID", {
        err: CIDError.exposeErrorProperties(err),
      });
    }
  }

  private static logGuestWarning(
    ctx: IContext,
    userData: IUserEventData,
    centerUserID: string,
  ): void {
    if (
      userData.spotnanaPersonaType?.toLowerCase() === PersonaType.GUEST.toLowerCase() &&
      !("creatorID" in userData)
    ) {
      ctx.logger.warn(
        "UserEventData does not contain 'creatorID'. Make sure this guest is a delegate",
        centerUserID,
      );
    }
  }

  private static handleTMCError(ctx: IContext, errMessage: string, err: any): never {
    ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
    throw new CIDError(errMessage, { cause: err });
  }

  private static handleGetUserError(ctx: IContext, err: any): any {
    const errMessage = "Error getting user from TMC";
    if (err.includes("no")) {
      ctx.logger.info("No user profile found in TMC");
      return null;
    }

    ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
    throw new CIDError(errMessage, { cause: err });
  }

  private static determinePersona(personaType?: string): PersonaType {
    switch (personaType?.toLowerCase()) {
      case "guest":
        return PersonaType.GUEST;
      default:
        return PersonaType.EMPLOYEE;
    }
  }

  static async sendTMCUserIDUpdateEvent({
    centerUserID,
    tmcUserID,
    orgID,
    orgTMCName,
    skipEvent,
    ctx,
    persona,
  }: {
    centerUserID: string;
    ctx: IContext;
    orgID: string;
    orgTMCName: string;
    skipEvent: boolean;
    tmcUserID: string;
    persona?: PersonaType;
  }) {
    const userUpdate = {
      ID: centerUserID,
      integrationInfo: {
        [orgTMCName]: {
          externalID: tmcUserID,
        },
      },
    };

    if (persona) {
      set(userUpdate, ["integrationInfo", orgTMCName, "persona"], persona);
    }

    try {
      await UserEventStore.writeEvent(orgID, "update", userUpdate, ctx, skipEvent);
    } catch (err) {
      ctx.logger.error(
        `Error writing ${orgTMCName} specific userID event for org: ${orgID}, user: ${centerUserID}`,
        {
          event: userUpdate,
          err,
        },
      );
    }
  }

  static async processUserUpdate(userData: IUserEventData, userOrg: IOrganization, ctx: IContext) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (orgTMCName) {
      let reactivateUser = false;
      if (isBoolean(userData.archived) === true && userData.archived === false) {
        reactivateUser = true;
      }
      const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
      if (!userData.ID) throw new Error("User ID is required to get a user");
      const userObject = await Users.getByID_private(userData.ID, ctx);
      if (!userObject) {
        throw new Error(`User not found. ID: ${userData.ID}`);
      }

      const userTMCID = userObject.integrationInfo?.[orgTMCName]?.externalID;
      const userTMCPersona =
        userObject.integrationInfo?.[orgTMCName]?.persona || UserCreateRequestPersonaEnum.EMPLOYEE;

      if (userObject?.defaultCostCenter) {
        const tmcCostCenterID = await TMCCostCenters.getTMCCostCenterID({
          costCenterID: userObject?.defaultCostCenter?.ID,
          orgID: userObject?.orgID,
          tmcName: orgTMCName,
          ctx,
        });
        if (tmcCostCenterID) {
          if (reactivateUser) {
            set(userObject, "tmcCostCenterID", tmcCostCenterID);
          } else {
            set(userData, "tmcCostCenterID", tmcCostCenterID);
          }
        } else {
          ctx.logger.error("Error getting default costCenter external ID", {
            costCenterID: userObject?.defaultCostCenter?.ID ?? "<undefined>",
            userID: userData.ID,
          });
        }
      }
      if (userTMCID) {
        if (reactivateUser) {
          const response = await tmcClient.activateUser(userTMCID, userObject).catch((err) => {
            const errMessage = "Error re-activating user from TMC: ";
            ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
            throw new CIDError(errMessage, { cause: err });
          });

          ctx.logger.info(
            `TMC user has been re-activated: ${response.ID}, Center user ID: ${userObject.ID}`,
          );
          if (userTMCID !== response.ID) {
            await TMCUsers.updateIntegrationInfo({
              ctx,
              orgID: userObject.orgID,
              orgTMCName,
              centerUserID: userObject.ID,
              userTMCID: response.ID,
              persona: userTMCPersona,
            });
          }

          await tmcClient.syncCreatedUser(userTMCID, userObject).catch((err) => {
            const errMessage = "Error sync re-activated user in TMC: ";
            ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
            throw new CIDError(errMessage, { cause: err });
          });
        } else {
          // if default approver was changed, we must update approver or remove it
          if (userData.changes?.includes("syncDefaultApproverId")) {
            if (userData.syncDefaultApproverId) {
              const defaultApproverObject = await Users.getByID_private(
                userData.syncDefaultApproverId,
                ctx,
              );
              //  if approver doesn`t have ingegration info, we shouldn`t override existing value
              if (defaultApproverObject?.integrationInfo?.[orgTMCName]?.externalID) {
                userData.tmcDefaultApproverId =
                  defaultApproverObject?.integrationInfo?.[orgTMCName]?.externalID;
                userData.changes?.push("tmcDefaultApproverId");
              } else if (userOrg?.partnerFields?.spotnana?.orgID) {
                const request = Utils.getLambdaServiceRequest(
                  "emails",
                  3,
                  0,
                  "POST",
                  "/v3.0/failed-tmc-approver-sync/private",
                  ctx,
                );
                request.body = { orgID: userOrg.ID, orgName: userOrg.name };
                await request.send();
              }
            } else {
              userData.changes?.push("tmcDefaultApproverId");
            }
          }
          await tmcClient.updateUser(userData, userObject);

          await tmcClient.syncUpdatedUser(userData, userObject).catch((err) => {
            const errMessage = "Error sync updated user in TMC: ";
            ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
            throw new CIDError(errMessage, { cause: err });
          });
        }
      } else if (reactivateUser) {
        const errMessage = `User ID: ${userObject.ID}, email: ${userObject.emailAddress} doesn't have ${orgTMCName} ID. Probably needs manual fixing`;
        ctx.logger.error(errMessage);
        throw new CIDError(errMessage);
      }

      ctx.logger.verbose("TMC user has been updated: ", userData.ID);
    }
  }

  static async processBulkUserUpdate({
    ctx,
    org,
    orgID,
    users,
  }: {
    ctx: IContext;
    org: IOrganization;
    orgID: string;
    users: IUserEventData[];
  }) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(org);
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName!, org);
    ctx.logger.verbose(`Going to update ${users.length} users in org: `, org.ID);

    const isSpotnanaBulkDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-spotnana-bulk-default-approver",
    );

    const orgUsers: IUser[] = isSpotnanaBulkDefaultApproverEnabled
      ? await Users.getAllInOrgPrivate(ctx, {
          archived: false,
        })
      : [];

    const response = {};
    for (const user of users) {
      try {
        if (!user.ID) throw new Error("User ID is required to get a user");
        if (orgTMCName) {
          const userObject = await Users.getByID_private(user.ID, ctx);
          const userTMCID = userObject?.integrationInfo?.[orgTMCName]?.externalID;
          if (userTMCID) {
            if (userObject?.defaultCostCenter) {
              const tmcCostCenterID = await TMCCostCenters.getTMCCostCenterID({
                costCenterID: userObject?.defaultCostCenter?.ID,
                orgID: userObject?.orgID,
                tmcName: orgTMCName,
                ctx,
              });
              if (tmcCostCenterID) {
                set(user, "tmcCostCenterID", tmcCostCenterID);
              } else {
                ctx.logger.error("Error getting default costCenter external ID", {
                  costCenterID: userObject?.defaultCostCenter?.ID ?? "<undefined>",
                  userID: user.ID,
                });
              }
            }
            if (isSpotnanaBulkDefaultApproverEnabled && "defaultApprover" in user) {
              if (user.defaultApprover?.ID) {
                const defaultApproverUser = orgUsers.find(
                  (item) => item?.ID === user.defaultApprover?.ID,
                );
                if (defaultApproverUser?.integrationInfo?.spotnana?.externalID) {
                  set(
                    user,
                    "tmcDefaultApproverId",
                    defaultApproverUser?.integrationInfo?.spotnana?.externalID,
                  );
                  user.changes?.push("tmcDefaultApproverId");
                }
              } else {
                set(user, "tmcDefaultApproverId", null);
                user.changes?.push("tmcDefaultApproverId");
              }
            }
            await tmcClient.updateUser(user, userObject);
          }
          response[user.ID] = userTMCID;
          ctx.logger.info("TMC user has been updated: ", user.ID);
        }
      } catch (err) {
        ctx.logger.error("TMC User update error:", err);
      }
    }
    return response;
  }

  static async processUserDelete(userData: IUserEventData, userOrg: IOrganization, ctx: IContext) {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(userOrg);
    if (!userData.ID) throw new Error("User ID is required to get a user");

    if (orgTMCName) {
      const userObject = await Users.getByID_private(userData.ID, ctx);
      const userTMCID = userObject?.integrationInfo?.[orgTMCName]?.externalID;
      if (userTMCID) {
        const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName as TMCName, userOrg);
        await tmcClient.deleteUser(userTMCID).catch((err) => {
          const errMessage = "Error deleting user from TMC: ";
          ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
          throw new CIDError(errMessage, { cause: err });
        });

        ctx.logger.info("TMC user has been deleted:", userData.ID);
      }
    }
  }

  static async processBulkUserCreate({
    orgData,
    shouldTryMatchingUsers,
    ctx,
    tmcCostCenters,
  }: {
    ctx: IContext;
    orgData: IOrganization;
    shouldTryMatchingUsers: boolean;
    tmcCostCenters?: TMCCostCenter[];
  }): Promise<void> {
    const tmcName = TMCOrganizations.getTMCNameFromOrg(orgData);
    if (!tmcName) {
      ctx.logger.warn("Invalid TMC name for org:", { orgData });
      return;
    }

    if (!orgData.partnerFields?.[tmcName]?.orgID) {
      ctx.logger.warn("TMC not fully connected for org", { orgData });
      return;
    }
    ctx.logger.verbose(`TMC fully connected for org: ${orgData.ID}; beginning user sync`);
    try {
      const request = Utils.getLambdaServiceRequest("travel", 3, 0, "POST", "/v3.0/tmc/users", ctx);
      request.queryParams = { shouldtrymatchingusers: shouldTryMatchingUsers };
      request.body = {
        orgID: orgData.ID,
      };
      //Add tmc costCenters to request body
      if (!isEmpty(tmcCostCenters)) {
        set(request, "body.tmcCostCenters", tmcCostCenters);
      }
      await request.send();
    } catch (err) {
      ctx.logger.error("Failed to initiate user to TMC sync", { tmcName, err });
    }
  }

  static async getUserIDsWithPersonaByEmail(
    orgData: IOrganization,
    ctx: IContext,
  ): Promise<Record<string, { ID: string; persona: PersonaType }> | undefined> {
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(orgData);
    if (!orgTMCName) {
      ctx.logger.warn("Invalid TMC name for org:", { orgData });
      return;
    }
    ctx.logger.verbose("ORGNAME", { orgTMCName });
    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName!, orgData);
    try {
      const tmcOrgID = orgData.partnerFields?.[orgTMCName]?.orgID;
      ctx.logger.verbose("ID", { tmcOrgID });
      if (!tmcOrgID) {
        throw new Error(`Org ${orgData.ID} doesn't have travel integration`);
      }
      const tmcUsers = [...(await tmcClient.getUsersList(tmcOrgID))];
      ctx.logger.verbose(`There are ${tmcUsers.length} users in ${tmcOrgID} TMC org`);

      const userIDsWithPersonaByEmail: Record<string, { ID: string; persona: PersonaType }> = {};
      for (const tmcUser of tmcUsers) {
        ctx.logger.verbose("userBasicInfo", { tmcUser: tmcUser.userBasicInfo });
        const user = {
          ID: tmcUser.userBasicInfo.userOrgId?.userId.id,
          persona: tmcUser.userBasicInfo.persona,
        };
        userIDsWithPersonaByEmail[tmcUser.userBasicInfo.email.toLowerCase()] = user;
      }

      return userIDsWithPersonaByEmail;
    } catch (err) {
      const errMessage = "Error getting/processing list of users from TMC: ";
      ctx.logger.error(errMessage, { error: CIDError.exposeErrorProperties(err) });
      throw new CIDError(errMessage, { cause: err });
    }
  }

  static async processCostCenterUserChange(data: ProcessCostCenterUserChangeData, ctx: IContext) {
    const { costCenterID, org, users } = data;
    const currentCostCentersUsersIDs: string[] = get(users, "current", []);
    const deletedCostCentersUsersIDs: string[] = get(users, "remove", []);
    const orgTMCName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!orgTMCName) {
      ctx.logger.warn("Invalid TMC name for org:", { org });
      return;
    }

    ctx.user.orgID = org.ID;

    const tmcClient = BaseTMC.createTMCClient(ctx, orgTMCName, org);
    await tmcClient.syncTravelArrangersRolesByUsersCenterIDs({
      event: SyncTravelArrangersRolesEventENUM.CostCenterUpdated,
      costCenterUpdateData: {
        costCenterID,
        affectedUsersIDs: {
          currentCostCentersUsersIDs,
          deletedCostCentersUsersIDs,
        },
      },
    });
  }

  static async updateIntegrationInfo({
    ctx,
    orgID,
    orgTMCName,
    centerUserID,
    userTMCID,
    persona,
    skipEvent = false,
  }: {
    centerUserID: string;
    ctx: IContext;
    orgID: string;
    orgTMCName: string;
    userTMCID: string;
    persona?: PersonaType;
    skipEvent?: boolean;
  }) {
    ctx.logger.info("Updating integration info for user = ", centerUserID);
    const integrationInfo = {
      [orgTMCName]: {
        externalID: userTMCID,
      },
    };
    if (!isNil(persona)) {
      set(integrationInfo, [orgTMCName, "persona"], persona.toUpperCase());
    }
    await TMCUsers.sendIntegrationInfoUpdateEvent({
      ctx,
      centerUserID,
      orgID,
      skipEvent,
      integrationInfo,
    });
  }

  static async sendIntegrationInfoUpdateEvent({
    ctx,
    centerUserID,
    orgID,
    skipEvent,
    integrationInfo,
  }: {
    centerUserID: string;
    ctx: IContext;
    integrationInfo: IIntergrationInfo;
    orgID: string;
    skipEvent: boolean;
  }): Promise<void> {
    const eventData = {
      ID: centerUserID,
      integrationInfo,
    };

    try {
      await UserEventStore.writeEvent(orgID, "updateIntegrationInfo", eventData, ctx, skipEvent);
    } catch (err) {
      ctx.logger.error(
        `Error writing updating integration info event for org: ${orgID}, user: ${centerUserID}`,
        {
          event: eventData,
          err,
        },
      );
    }
  }
}
