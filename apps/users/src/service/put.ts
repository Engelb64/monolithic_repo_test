import type { Operation } from "fast-json-patch";
import _ from "lodash";

import { CardProgramType, CardStatus, type ICard } from "@core/cards-sdk";
import { Organizations } from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  highestRole,
  Permissions,
  RoleCode,
  UserAdapter,
  type Api,
  type IAddress,
  type IContext,
  type IEntityReference,
  type ITravelArrangerOfInfo,
  type IUser,
  type IUserCard,
  type IUserReference,
  type IUserWithData,
} from "@core/common";
import { HRISUtils } from "@core/common/src/classes/HRISUtils";
import { ShippingPreference } from "@core/common/src/interfaces/CardReissuance";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import type { IDBEventItem } from "@core/dynamodb";
import { Validators } from "@core/service";
import { CountryValidator } from "@core/service/src/classes/Validators";

import { UserSanctionLock } from "../../../../apps/utils/src/userSanctionLock";
import DefaultApproverAPI from "../default-approver/api";
import type {
  Schedule as DefaultApproverSchedule,
  DefaultApproverUpsertRequest,
} from "../default-approver/domain/defaultApprover";
import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import { ImportUsers } from "./importUsers";
import swagger from "./swagger.json";
import { UserUtilities, validCharacters } from "./utils";

export type IUserPost = {
  costCenterIDs: string[];
  defaultCostCenterID: string;
  insightsViewerOf: { costCenterIDs: string[] };
  cards?: string[];
  defaultApproverID?: string | null;
  defaultApproverSchedule?: DefaultApproverSchedule[];
  delegateOf?: IUserReference | string[];
  office?: string;
  spotnanaPersonaType?: string;
  travelArrangerOf?: IUserReference | string[];
  travelPolicies?: string[];
} & Omit<
  IUser,
  | "defaultApproverSchedule"
  | "costCenterIDs"
  | "defaultCostCenterID"
  | "cards"
  | "delegateOf"
  | "insightsViewerOf"
  | "travelArrangerOf"
>;

type PutInput = {
  body: IUserPost;
  orgID: string;
  userID: string;
};

type GetDeltaInput = {
  body: IUserPost;
  orgID: string;
  user: IUser;
  userID: string;
  address?: IAddress;
};

type UserSanctionStatus = Pick<IUserWithData, "ID" | "emailAddress" | "sanctionStatus">;

export default class PutUser {
  /*
    WARNING when editing - Do NOT attempt to log the raw request object
    It may contain raw user submitted passwords!
  */
  static async handleRequest(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const userID = request.pathParams?.userID;
      if (!userID) {
        ctx.logger.error("No userID posted!");
        return ApiResponse.invalidRequest("No userID posted!");
      }

      if (!request.requestBody || _.keys(request.requestBody).length == 0) {
        ctx.logger.error("PUT contains no body");
        return ApiResponse.invalidRequest("No body provided");
      }

      const body: IUserPost = request.requestBody;
      if (Array.isArray(body.cards) && body.cards.length > 0) {
        body.cards = body.cards.map((entry: IUserCard | string): string =>
          typeof entry === "string" ? entry : entry.ID,
        ); // replace
      }

      if (Array.isArray(body.delegateOf) && body.delegateOf.length > 0) {
        body.delegateOf = body.delegateOf.map((entry: IUserReference | string): string =>
          typeof entry === "string" ? entry : entry.ID,
        );
      }

      if (Array.isArray(body.travelArrangerOf) && body.travelArrangerOf.length > 0) {
        body.travelArrangerOf = body.travelArrangerOf.map(
          (entry: IUserReference | string): string =>
            typeof entry === "string" ? entry : entry.ID,
        );
      }

      let { orgID } = ctx.user;
      if (ctx.user.hasRole(RoleCode.CR) && request.queryParams?.orgid) {
        orgID = request.queryParams.orgid;
      }

      if (!_.isEmpty(body.travelArrangerOfInfo)) {
        await UserUtilities.validateTravelArrangerOfInfo(ctx, body.travelArrangerOfInfo, orgID);
      }

      await PutUser.put(ctx, {
        orgID,
        userID,
        body,
      });

      return ApiResponse.noContent();
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.statusCode === 500) {
        // @ts-expect-error TS18046
        error.body = "Failed to edit user. Please try again.";
      }
      throw error;
    }
  }

  static async put(ctx: IContext, { orgID, userID, body }: PutInput): Promise<ApiResponse> {
    const isEffectiveDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-effective-approver",
    );

    if (isEffectiveDefaultApproverEnabled && body?.defaultApproverSchedule) {
      const [scheduleError] = Validators.SchemaValidator.validate(
        body.defaultApproverSchedule,
        ctx.params?.OpenAPI.definitions.DefaultApproverSchedule,
      );

      if (scheduleError) {
        throw ApiResponse.invalidRequest(`${scheduleError.property} ${scheduleError.message}`);
      }
    }

    const address = body?.billingAddress;
    if (address) {
      const validator = new Validators.AddressValidator();
      await validator.validate(address);
    }

    const [travelPoliciesError] = Validators.SchemaValidator.validate(
      body.travelPolicies,
      ctx.params?.OpenAPI.definitions.TravelPolicies,
    );

    if (travelPoliciesError) {
      throw ApiResponse.invalidRequest(
        `${travelPoliciesError.property} ${travelPoliciesError.message}`,
      );
    }

    if (body.spotnanaPersonaType) {
      const [spotnanaPersonaTypeError] = Validators.SchemaValidator.validate(
        body.spotnanaPersonaType,
        ctx.params?.OpenAPI.definitions.SpotnanaPersonaType,
      );

      if (spotnanaPersonaTypeError)
        throw ApiResponse.invalidRequest(
          `${spotnanaPersonaTypeError.property} ${spotnanaPersonaTypeError.message}`,
        );
    }

    const fieldsToUpdate = Object.keys(body);
    const selfPhoneUpdate =
      ctx.user.ID === userID && fieldsToUpdate.length === 1 && fieldsToUpdate[0] === "phone";

    if (
      !ctx.callerHasAdminAccess() &&
      !selfPhoneUpdate &&
      [RoleCode.travelArranger, RoleCode.TM].some((travelRole) => ctx.user.hasRole(travelRole))
    ) {
      const canUpdate = await UserUtilities.hasUserTravelPermissionToChangeGuestTraveler(
        ctx.user,
        userID,
        ctx,
      );

      if (!canUpdate) throw ApiResponse.forbidden("You can't update this user. It is out of scope");
    }

    const { user } = await UserUtilities.getUserProjection(ctx, {
      orgID,
      userID,
    });

    if (!user || orgID !== user.orgID) {
      throw ApiResponse.notFound();
    }

    const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user });
    if (!opPermitted) {
      throw ApiResponse.forbidden();
    }

    const organization = await Organizations.getOrganization(orgID, ctx);
    const isOrgConnectToSpotnana = !!organization?.partnerFields?.spotnana;
    if (
      isOrgConnectToSpotnana &&
      !user.integrationInfo?.spotnana?.externalID &&
      !ctx.user.roles?.includes(RoleCode.CR)
    ) {
      if (user.archived && "archived" in body && !body.archived) {
        ctx.logger.warn("Make sure this user will be created in Spotnana after reactivation!");
      } else {
        throw ApiResponse.invalidRequest(
          `${
            user.roles.includes(RoleCode.guestTraveler) ? "Guest" : "User"
          } is still being created in Spotnana. Please try again in a moment.`,
        );
      }
    }

    if (isEffectiveDefaultApproverEnabled) {
      // don't update default approver when reactivating user or whenever defaultApproverID is undefined
      if (body.defaultApproverID === undefined) {
        ctx.logger.verbose(
          "defaultApproverID is undefined on body. will not upsert default approver",
        );
      } else {
        const defaultApprover: DefaultApproverUpsertRequest = {
          orgID,
          userID,
          defaultApprover: {
            userID,
            schedule: body.defaultApproverSchedule,
            defaultApproverID: body.defaultApproverID ?? null,
          },
        };

        try {
          const userDefaultApprover = await DefaultApproverAPI.defaultApproverUpsert(
            defaultApprover,
            ctx,
          );
          if (body.defaultApproverID) {
            body.defaultApprover = {
              ...user.defaultApprover,
              ID: userDefaultApprover.defaultApproverID ?? undefined,
            };
          }
          if (body.defaultApproverSchedule) {
            body.defaultApproverSchedule = userDefaultApprover.schedule;
          }
        } catch (err) {
          throw ApiResponse.invalidRequest(String(err));
        }
      }
    }

    const delta = await PutUser.getDelta(ctx, {
      orgID,
      userID,
      user,
      address,
      body,
    });

    if (!delta) {
      ctx.logger.verbose("ignoring update - no changes detected");
      return ApiResponse.noContent();
    }

    const newDefaultCostCenter = delta.delta?.defaultCostCenter?.ID;
    const canUpdateCostCenter = newDefaultCostCenter
      ? await UserUtilities.editAllowedByConstraints(ctx, {
          user: { ...user, defaultCostCenterID: newDefaultCostCenter },
        })
      : true;

    if (!canUpdateCostCenter) {
      return ApiResponse.forbidden();
    }

    const event = delta.delta;
    // create UPSERT record in DB
    // orgID and loginID are always required - even though orgID does not change
    event.orgID = user.orgID;
    event.loginID = event.loginID ?? user.loginID;
    event.ID = user.ID;
    // include 'changes' field so listeners can easily understand what was changed
    // without having to do their own diff
    event.changes = delta.changes;

    const isCardReissuanceEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-card-reissuance-backend",
    );

    const isCardReissuanceInActive = await UserUtilities.isCardReissuanceRenewalStatusInActive(
      ctx,
      orgID,
    );

    if (
      delta.changes.includes("billingAddress") &&
      isCardReissuanceEnabled &&
      isCardReissuanceInActive &&
      user.billingAddress?.isVerified
    ) {
      event.billingAddress = {
        ...event.billingAddress,
        isChanged: true,
        isVerified: false,
        timestamp: new Date().toISOString(),
      };
    }

    await UserUtilities.addUserEvent(ctx, {
      param: event,
      eventType: "update",
      skipEvent: false,
    });

    ctx.logger.verbose("Successfully updated user..");

    return ApiResponse.noContent();
  }

  static async enableFraudAlert(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      if (!request.requestBody?.enable) {
        return ApiResponse.invalidRequest("Request body is required with 'enable' flag value.");
      }

      const userID = ctx.user.ID;
      const orgID = UserUtilities.getSafeOrgID(request, ctx);
      let user: IUser | undefined;
      try {
        const result = await UserUtilities.getUserProjection(ctx, {
          orgID,
          userID,
        });
        ({ user } = result);
      } catch (error) {
        throw ApiResponse.fromError(error);
      }

      if (!user) {
        return ApiResponse.notFound();
      }

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user });
      if (!opPermitted) {
        return ApiResponse.forbidden();
      }

      if (!user.phone) {
        return ApiResponse.invalidRequest(
          "User must have phone number added to the profile in order to enroll for fraud alert.",
        );
      }

      user.toggles = await FeatureTogglesV2.getForUser(user, ctx);

      user.featureFlags = await ctx.params?.featureFlags?.getAllFlags({
        organization: { key: user.orgID },
        user: { key: user.ID },
      });

      let cards: ICard[];
      try {
        cards = await UserUtilities.getUserCards(userID, ctx);
      } catch (error) {
        if ((error as ApiResponse).statusCode === 404) {
          cards = [];
        } else {
          throw ApiResponse.fromError(error);
        }
      }
      if (!cards?.length) {
        return ApiResponse.invalidRequest(
          "User does not have any cards, cannot enroll for fraud alert.",
        );
      }

      // cannot enable fraud alerts for debit cards
      const activeCards = cards.filter((card) => {
        return (
          card.statusCode ===
            (CardStatus.Open || CardStatus.Inactive || CardStatus.IssuedInactive) &&
          card.type != CardProgramType.debit
        );
      });

      if (!activeCards?.length) {
        return ApiResponse.invalidRequest(
          "User does not have an active credit card, cannot enroll for fraud alert.",
        );
      }

      const errors: unknown[] = [];
      for (const card of activeCards) {
        const userProfile = user;
        userProfile.fraudEnrolled = request.requestBody.enable;
        try {
          await UserUtilities.enrollFraudAlert(user, card, ctx);
          ctx.logger.verbose(
            `Card ID ${card.ID} is now ${
              userProfile.fraudEnrolled ? "enrolled for" : "unenrolled from"
            } fraud alert.`,
          );
        } catch (error) {
          ctx.logger.error(`Failed to enroll card ID ${card.ID} for fraud alert.`, { error });
          errors.push(error);
        }
      }

      if (errors.length) {
        ctx.logger.error("Failed to update fraud alert enrollment", { errors });

        return ApiResponse.serverError();
      }

      const patch: Operation = {
        op: "add",
        path: "/fraudEnrolled",
        value: request.requestBody.enable,
      };

      ctx.logger.verbose("Going to write user patch event");
      await UserUtilities.addPatchEvent(ctx, {
        orgID: user.orgID,
        userID: user.ID,
        operations: [patch],
      });

      ctx.logger.verbose("Successfully set fraud alert for user.");

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Failed to enable fraud alert", { error: err });
      throw err;
    }
  }

  static async importUsers(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const body = request.requestBody;
      const [error] = Validators.SchemaValidator.validate(
        body,
        ctx.params?.OpenAPI.definitions.ImportUsersRequest,
      );

      if (error) {
        throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
      }

      const { orgID } = ctx.user;
      const { fileName, bucket, requestedByUser } = body;
      const externalBucket = bucket || null;
      const { range } = body;

      ctx.logger.verbose("Users: Start Users import", fileName);
      const {
        rowCount,
        hasError,
        downloadURI,
        criticalErrRawCount,
        cardsData,
        totalRows,
        costCentersObject,
        welcomeEmailsUsersList,
        updateTmcUsers,
      } = await ImportUsers.importUsers(ctx, {
        orgID,
        fileName,
        externalBucket,
        range,
        requestedByUser,
      });

      if (hasError) {
        const invalidRequestData = {
          errorMessage: {
            usersCount: rowCount,
            message:
              "Invalid request. Not all users were imported. Download the error file for details",
            downloadURI,
            criticalErrRawCount,
            cardsData,
            totalRows,
            hasError,
            costCentersObject,
            welcomeEmailsUsersList,
            updateTmcUsers,
          },
        };

        ctx.logger.error(
          "Import: Not all users were imported. Download the error file for details",
          invalidRequestData,
        );

        return ApiResponse.invalidRequest(invalidRequestData, true);
      }

      return ApiResponse.ok({
        usersCount: rowCount,
        totalRows: rowCount,
        cardsData,
        welcomeEmailsUsersList,
        costCentersObject,
        updateTmcUsers,
      });
    } catch (err) {
      ctx.logger.error("import users error", { error: err });
      // @ts-expect-error TS2339
      if (err?.statusCode) {
        throw err;
      }

      throw ApiResponse.serverError(err);
    }
  }

  static async importDelegates(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const body = request.requestBody;
      const [error] = Validators.SchemaValidator.validate(
        body,
        ctx.params?.OpenAPI.definitions.ImportUsersRequest,
      );
      if (error) {
        throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
      }

      const { orgID } = ctx.user;
      const { fileName, bucket } = body;
      const externalBucket = bucket || null;
      const { range } = body;

      ctx.logger.verbose("Users: Start Delegates import", fileName);

      const { rowCount, hasError, downloadURI, totalRows } = await ImportUsers.importDelegates(
        ctx,
        {
          orgID,
          fileName,
          externalBucket,
          range,
        },
      );

      if (hasError) {
        const invalidRequestData = {
          errorMessage: {
            usersCount: rowCount,
            totalRows,
            message:
              "Invalid request. Not all users were imported. Download the error file for details",
            downloadURI,
          },
        };

        ctx.logger.error(
          "Import Delegates: Not all users were imported. Download the error file for details",
          invalidRequestData,
        );

        return ApiResponse.invalidRequest(invalidRequestData, true);
      }

      return ApiResponse.ok({ usersCount: rowCount, totalRows });
    } catch (err) {
      ctx.logger.error("import delegates error", { error: CIDError.exposeErrorProperties(err) });
      // @ts-expect-error TS2339
      if (err?.statusCode) {
        throw err;
      }
      throw ApiResponse.serverError(err);
    }
  }

  public static async getDelta(
    ctx: IContext,
    { orgID, user, userID, address, body }: GetDeltaInput,
  ): Promise<{ changes: string[]; delta: Record<string, any> } | undefined> {
    // make the modifications to the user record
    const current: IUser = user;
    const delta: Record<string, any> = {}; // actual field changes to merge into an existing user record
    const changes: string[] = []; // list of changed fields - to aid consumers to understand what changed

    if (body.loginRestricted) {
      if (body.spotnanaPersonaType?.toLowerCase() === "employee") {
        throw ApiResponse.invalidRequest(
          "loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
        );
      }
      if (
        current.integrationInfo?.spotnana?.persona?.toLowerCase() === "employee" &&
        body.spotnanaPersonaType?.toLowerCase() !== "guest"
      ) {
        throw ApiResponse.invalidRequest(
          "loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
        );
      }
    }

    if (body.spotnanaPersonaType?.toLowerCase() === "employee") {
      if (body.loginRestricted) {
        throw ApiResponse.invalidRequest(
          "loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
        );
      }
      if (current.loginRestricted && body.loginRestricted !== false) {
        throw ApiResponse.invalidRequest(
          "loginRestricted can't be true if spotnanaPersonaType is EMPLOYEE",
        );
      }
    }

    // predefined list of fields that can be altered
    const updatableFields = [
      "emailVerified",
      "title",
      "department",
      "employeeID",
      "avatarBackgroundColor",
      "DOB",
      "archived",
      "loginRestricted",
      "spotnanaPersonaType",
      "office",
      "reimbursementPolicy",
      "defaultApprover",
      "defaultApproverSchedule",
    ];
    let updated = false;
    updatableFields.forEach((fieldName) => {
      if (_.has(body, fieldName) && !_.isEqual(current[fieldName], body[fieldName])) {
        ctx.logger.verbose(
          `field ${fieldName} value changed from ${current[fieldName]} to ${body[fieldName]}`,
        );
        delta[fieldName] = body[fieldName];
        updated = true;
        changes.push(fieldName);
      }
    });

    // Auto-set the loginDecommissioned property
    const isLoginDecommissioned = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: user.orgID },
        user: { key: user.ID, email: user.loginID },
      },
      "kill-switch-decommissioned-org",
    );
    if (isLoginDecommissioned?.enabled !== current.loginDecommissioned) {
      delta.loginDecommissioned = Boolean(isLoginDecommissioned?.enabled);
      updated = true;
      changes.push("loginDecommissioned");
    }

    const isSpotnanaDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-spotnana-default-approver",
    );

    if (isSpotnanaDefaultApproverEnabled) {
      const tempDefaultApproverID = body?.defaultApproverID || body.defaultApprover?.ID;
      if (
        (_.has(body, "defaultApproverID") || _.has(body, "defaultApprover.ID")) &&
        !_.isEqual(current.defaultApprover?.ID?.toLowerCase(), tempDefaultApproverID?.toLowerCase())
      ) {
        // Approver id was updated
        delta.syncDefaultApproverId = body.defaultApproverID;
        updated = true;
        changes.push("syncDefaultApproverId");
      } else if (current.defaultApprover?.ID && !tempDefaultApproverID) {
        // Approver id was removed
        delta.syncDefaultApproverId = null;
        updated = true;
        changes.push("syncDefaultApproverId");
      }
    }

    if (
      _.has(body, "emailAddress") &&
      !_.isEqual(current.emailAddress.toLowerCase(), body.emailAddress.toLowerCase())
    ) {
      ctx.logger.verbose(
        `field emailAddress value changed from ${current.emailAddress} to ${body.emailAddress}`,
      );
      delta.emailAddress = body.emailAddress;
      updated = true;
      changes.push("emailAddress");
    }

    if ("phone" in body) {
      const result = UserUtilities.validatePhone(body.phone);
      if (!result.success) {
        throw ApiResponse.invalidRequest(result.error);
      }

      const hasPhoneChange = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-manage-phone-numbers",
      );

      if (result.phone !== current.phone) {
        if (!!current.phone && !hasPhoneChange) {
          throw ApiResponse.forbidden();
        }
        delta.phone = result.phone;
        updated = true;
        changes.push("phone");
      }
    }

    let { insightsViewerOf } = body;
    let delegateOf = body.delegateOf
      ? _.uniq(body.delegateOf as string[]).filter((id) => id != userID)
      : null;

    let travelArrangerOf = body.travelArrangerOf
      ? _.uniq(body.travelArrangerOf as string[]).filter((id) => id != userID)
      : null;

    let { travelArrangerOfInfo } = body;

    const CHARACTER_LIMIT = {
      firstName: 15,
      lastName: 20,
    } as const;

    const firstNameField = "firstName";
    const lastNameField = "lastName";

    const updatableNameFields = [firstNameField, lastNameField];

    for (const fieldName of updatableNameFields) {
      if (body[fieldName] && !_.isEqual(current[fieldName], body[fieldName])) {
        body[fieldName] = body[fieldName].trim();
        if (!body[fieldName]) {
          throw ApiResponse.parameterRequired(String(fieldName));
        }

        if (body[fieldName].length > CHARACTER_LIMIT[fieldName]) {
          throw ApiResponse.invalidRequest(
            `${fieldName} character limit exceeded ${CHARACTER_LIMIT[fieldName]}`,
          );
        }

        if (!validCharacters.test(body[fieldName])) {
          throw ApiResponse.invalidRequest(`${fieldName} contains a non-alphabetical character`);
        }

        ctx.logger.verbose(
          `field ${fieldName} value changed from ${current[fieldName]} to ${body[fieldName]}`,
        );

        delta[fieldName] = body[fieldName];
        updated = true;
        changes.push(fieldName);
      }
    }

    const {
      roles,
      spotnanaPersonaType,
      costCenterIDs,
      defaultCostCenterID,
      travelPolicies,
      loginRestricted,
    } = body;
    if (roles) {
      // prevent elevation
      // @ts-expect-error TS2322
      const highestCallerRole: RoleCode = highestRole(ctx.user.roles);
      // @ts-expect-error TS2322
      const highestNewRole: RoleCode = highestRole(roles);

      const hasLegacyAccess =
        highestRole([highestNewRole, highestCallerRole]) === highestCallerRole;
      const hasUsersAccess = AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM],
        permissions: [Permissions.users.edit],
      });

      // prevent from users elevating their role

      if (!hasUsersAccess && !hasLegacyAccess) {
        throw ApiResponse.invalidRequest(
          `Caller with role ${highestCallerRole} cannot promote a user to ${highestNewRole}`,
        );
      }

      // changes?
      // Calculate the xor of roles
      // there should only be one of each role
      const diff = _.xor(current.roles, roles);

      if (!_.isEmpty(diff)) {
        if (ctx.user.hasRole(RoleCode.travelArranger) && !ctx.callerHasAdminAccess()) {
          throw ApiResponse.invalidRequest("Travel arranger can't update roles");
        }
        if (UserUtilities.isSupportUser(current) && !UserUtilities.isSupportUser(ctx.user)) {
          throw ApiResponse.invalidRequest("Can not update Support User roles");
        }

        UserUtilities.validateRoles(ctx, roles);

        try {
          const onRoleChange = async <T>(
            role: RoleCode,
            onAddRole: () => T | Promise<T>,
            onRemoveRole: () => T | Promise<T>,
          ): Promise<T | undefined> => {
            let result: T | undefined;
            if (roles.includes(role) && !current.roles.includes(role)) {
              result = await onAddRole();
              ctx.logger.verbose(`Caller is adding the '${role}' for this user on`, result);
            } else if (!roles.includes(role) && current.roles.includes(role)) {
              ctx.logger.verbose(`Caller is removing the '${role}' role for this user.`);
              result = await onRemoveRole();
            }

            return result;
          };

          await onRoleChange(
            RoleCode.insightsViewer,
            async () => {
              const ccIDs = body.insightsViewerOf?.costCenterIDs;
              if (!ccIDs) {
                throw "To assign insightsViewer role to this user caller must pass field 'insightsViewerOf'";
              }

              const costCenters = ccIDs
                ? await UserUtilities.getInsightsViewerCostCenters(orgID, ccIDs, ctx)
                : [];

              return {
                costCenters,
              };
            },
            () => {
              return { costCenters: [] };
            },
          ).then((r) => {
            if (r) {
              delta.insightsViewerOf = r;
              updated = true;
              changes.push("insightsViewerOf");
              // @ts-expect-error TS2322
              insightsViewerOf = null;
            }
          });

          await onRoleChange(
            RoleCode.expenseDelegate,
            async () => {
              const delegateReferences = delegateOf
                ? await UserUtilities.getUsersReferences(ctx, {
                    orgID,
                    usersOf: delegateOf,
                  })
                : [];

              return delegateReferences;
            },
            () => {
              return [];
            },
          ).then((r) => {
            if (r) {
              delta.delegateOf = r;
              updated = true;
              changes.push("delegateOf");
              delegateOf = null;
            }
          });

          await onRoleChange(
            RoleCode.travelArranger,
            async () => {
              const travelArrangerReferences = travelArrangerOf
                ? await UserUtilities.getUsersReferences(ctx, {
                    orgID,
                    usersOf: travelArrangerOf,
                    property: "travelArrangersOf",
                  })
                : [];

              return travelArrangerReferences;
            },
            () => {
              return [];
            },
          ).then((r) => {
            if (r) {
              delta.travelArrangerOf = r;
              updated = true;
              changes.push("travelArrangerOf");
              travelArrangerOf = null;
            }
          });

          await onRoleChange(
            RoleCode.travelArranger,
            () => false, // it means that there are no changes at all
            () => true, // clear 'travelArrngerOfInfo'
          ).then((clearTravelArrangerOfInfo) => {
            if (clearTravelArrangerOfInfo) {
              delta.travelArrangerOfInfo = null;
              changes.push("travelArrangerOfInfo");
              // @ts-expect-error TS2322
              travelArrangerOfInfo = null;
            }
            updated = true;
          });

          await onRoleChange(
            RoleCode.guestTraveler,
            () => null,
            () => {
              if (roles.includes(RoleCode.SP)) {
                return "EMPLOYEE";
              }
            },
          ).then((r) => {
            if (r && !spotnanaPersonaType) {
              body.spotnanaPersonaType = r;
            }
          });

          updated = true;
          changes.push("roles");

          // use the new value
          delta.roles = roles;
        } catch (e) {
          // @ts-expect-error TS2339
          throw ApiResponse.invalidRequest(e?.message || e);
        }
      }
    }

    if (insightsViewerOf) {
      const ccIDs: string[] = insightsViewerOf.costCenterIDs || [];
      const currentInsightsViewerOf = current.insightsViewerOf as any;
      const currentCostCenters: (IEntityReference | string)[] =
        (currentInsightsViewerOf ? currentInsightsViewerOf.costCenters : []) || [];

      const currentCostCenterIDs: string[] = currentCostCenters.map(
        (entry: IEntityReference | string): string =>
          typeof entry === "string" ? entry : entry.ID,
      );

      const diff = _.xor(ccIDs, currentCostCenterIDs);
      if (!_.isEmpty(diff)) {
        // Make sure user has 'insightsViewer' role before we modify cost centers
        if (
          _.includes(current.roles, RoleCode.insightsViewer) ||
          _.includes(delta.roles, RoleCode.insightsViewer)
        ) {
          if (ccIDs.length === 0) {
            throw ApiResponse.invalidRequest(
              "Caller must pass property insightsViewerOf.costCenterIDs",
            );
          }

          const costCenterList = await UserUtilities.getCostCentersByIDs(ctx, {
            orgID: ctx.user.orgID,
            costCenterIDs: ccIDs,
          });

          const costCenterDelta = UserUtilities.determineCostCenterChanges(
            ctx,
            currentInsightsViewerOf.costCenters,
            costCenterList,
          );

          if (costCenterDelta.changed) {
            ctx.logger.verbose("user will be insightsViewer for costCenters", ccIDs);

            delta.insightsViewerOf = {
              costCenters: costCenterDelta.costCenters,
            };
            updated = true;
            changes.push("insightsViewerOf");
          }
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update insightsViewerOf property of a user that does not have insightsViewer role.",
          );
        }
      }
    }

    if (delegateOf) {
      const currentDelegateOf: string[] = (current.delegateOf || []).map(
        (entry: IUserReference | string): string => (typeof entry === "string" ? entry : entry.ID),
      );

      const diff = _.xor(currentDelegateOf, delegateOf);
      if (diff.length > 0) {
        if (
          current.roles?.includes(RoleCode.expenseDelegate) ||
          delta.roles?.includes(RoleCode.expenseDelegate)
        ) {
          ctx.logger.verbose("user will be expenseDelegate for users", delegateOf);
          if (delegateOf.length > 0) {
            const delegateReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: delegateOf,
            });

            if (delegateReferences.length != delegateOf.length) {
              // There must have been an ID in delegateOf that wasn't a user ID in the org...
              const userIDs = _.map(delegateReferences, (d) => d.ID);
              const missingUserIDs = _.difference(delegateOf, userIDs);

              throw ApiResponse.invalidRequest(
                `Cannot update delegatesOf, ${JSON.stringify(
                  missingUserIDs,
                )} users do not exist in the org.`,
              );
            }

            delta.delegateOf = delegateReferences;
          } else {
            delta.delegateOf = [];
          }
          updated = true;
          changes.push("delegateOf");
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update delegateOf property of a user that does not have expenseDelegate role.",
          );
        }
      }
    }

    const isTravelArrangerOfInfoChanged = (
      prevInfo?: ITravelArrangerOfInfo,
      nextInfo?: ITravelArrangerOfInfo,
    ): boolean => {
      return !_.isEqualWith(prevInfo, nextInfo, (objValue, otherValue) => {
        if (_.isArray(objValue) && _.isArray(otherValue)) {
          return _.isEqual(
            objValue.map(({ ID }) => ID).sort(),
            otherValue.map(({ ID }) => ID).sort(),
          );
        }
      });
    };

    if (travelArrangerOf) {
      const currentTravelArrangerOf: string[] = (current.travelArrangerOf || []).map(
        (entry: IUserReference | string): string => (typeof entry === "string" ? entry : entry.ID),
      );

      const diff = _.xor(currentTravelArrangerOf, travelArrangerOf);
      if (diff.length > 0) {
        if (
          current.roles?.includes(RoleCode.travelArranger) ||
          delta.roles?.includes(RoleCode.travelArranger)
        ) {
          if (travelArrangerOf.length > 0) {
            const travelArrangerReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: travelArrangerOf,
              property: "travelArrangersOf",
            });

            if (travelArrangerReferences.length != travelArrangerOf.length) {
              // There must have been an ID in travelArrangerOf that wasn't a user ID in the org...
              const userIDs = _.map(travelArrangerReferences, (d) => d.ID);
              const missingUserIDs = _.difference(travelArrangerOf, userIDs);

              throw ApiResponse.invalidRequest(
                `Cannot update travelArrangerOf, ${JSON.stringify(
                  missingUserIDs,
                )} users do not exist in the org.`,
              );
            }

            delta.travelArrangerOf = travelArrangerReferences;
          } else {
            delta.travelArrangerOf = [];
          }
          updated = true;
          changes.push("travelArrangerOf");
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update travelArrangerOf property of a user that does not have travelArranger role.",
          );
        }
      }
    }

    if (travelArrangerOfInfo) {
      // TODO: check with code
      if (
        current.roles?.includes(RoleCode.travelArranger) ||
        delta.roles?.includes(RoleCode.travelArranger)
      ) {
        // prepare 'travelArrangerOfInfo' if it is in the request body
        if (travelArrangerOfInfo?.users?.length) {
          // take only unique users and filter itself
          travelArrangerOfInfo.users = _.uniqBy(travelArrangerOfInfo.users, "ID").filter(
            ({ ID }) => ID !== userID,
          );
        }
        const hasChanges = isTravelArrangerOfInfoChanged(
          current.travelArrangerOfInfo,
          travelArrangerOfInfo,
        );
        if (hasChanges) {
          if (travelArrangerOfInfo.users?.length) {
            const travelArrangerUserReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: travelArrangerOfInfo.users.map(({ ID }) => ID),
              property: "travelArrangerOfInfo",
            });

            travelArrangerOfInfo.users = travelArrangerUserReferences;
          }
          delta.travelArrangerOfInfo = travelArrangerOfInfo;
          updated = true;
          changes.push("travelArrangerOfInfo");
        }
      } else {
        throw ApiResponse.invalidRequest(
          "Cannot update travelArrangerOfInfo property of a user that does not have travelArranger role.",
        );
      }
    }

    // consider address changes separately - more complex
    if (address) {
      const existingAddress = current.billingAddress;
      if (!_.isEqual(address, existingAddress)) {
        delta.billingAddress = address;
        updated = true;
        changes.push("billingAddress");
      }
    }

    const shouldAllowEmail = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-email-change",
    );

    const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(ctx);

    if (changes.includes("emailAddress")) {
      if (!shouldAllowEmail && !ctx.user.roles?.includes(RoleCode.CR)) {
        // TODO: remove this log after fixing FS-174
        ctx.logger.info("Email address cannot be changed for this org.", {
          ldContext: {
            organization: { key: ctx.user.orgID },
            user: { key: ctx.user.ID, email: ctx.user.emailAddress },
          },
        });

        throw ApiResponse.forbidden("Email address cannot be changed");
      }

      const isMultiEntityToggleEnabled = await FeatureTogglesV2.orgHasToggle(
        orgID,
        "multiEntity",
        ctx,
      );

      ctx.logger.verbose(
        "User's emailAddress is being updated, going to update email in auth0 first...",
      );
      try {
        const emailStatus = await UserUtilities.validateEmailAddress(ctx, delta.emailAddress);
        const userData = await UserUtilities.getUserByLoginID(ctx, {
          loginID: delta.emailAddress,
          withToggles: true,
          orgID,
          isMultiEntityEnabled: isMultiEntityToggleEnabled,
        }).catch((err) => {
          if (err.statusCode === 404) {
            return null;
          }
          throw err;
        });

        if (userData && userData.ID !== userID) {
          // This must contain the string "already exists" in order to be overwritten in the catch block below.
          // It doesn't hurt to send the full string here just in case that check changes/fails (again) in the future.
          throw ApiResponse.invalidRequest(
            `A user with email address ${delta.emailAddress} already exists` +
              (isMultiEntityToggleEnabled ? " in this org." : "."),
          );
        }

        await authProviderUserManagement.updateUserEmail({
          email: delta.emailAddress,
          orgID,
          orgUserID: userID,
          firstName: delta.firstName ?? user.firstName,
          lastName: delta.lastName ?? user.lastName,
          originalUser: current,
        });

        ctx.logger.verbose(
          `User email is updated in ${authProviderUserManagement.getType()}, now will update the loginID.`,
        );

        delta.loginID = delta.emailAddress.toLowerCase();
        delta.emailStatus = emailStatus;
        updated = true;
        changes.push("loginID", "emailStatus");
      } catch (err) {
        ctx.logger.error("Failed to update user email in Auth0. Will not update emailAddress.", {
          error: CIDError.exposeErrorProperties(err),
        });
        const message =
          // @ts-expect-error TS18046
          err.statusCode === 400 && err.message?.includes("already exists")
            ? `A user with email address ${delta.emailAddress} already exists` +
              (isMultiEntityToggleEnabled ? " in this org." : ".")
            : "Failed to update user email";
        // @ts-expect-error TS18046
        throw ApiResponse.fromStatusCode(err.statusCode, message);
      }
    }

    if (changes.includes(firstNameField) || changes.includes(lastNameField)) {
      await authProviderUserManagement.updateUserName({
        email: delta.emailAddress ?? user.emailAddress,
        firstName: delta.firstName ?? user.firstName,
        lastName: delta.lastName ?? user.lastName,
      });
    }

    if (changes.includes("archived")) {
      const actionName = delta.archived ? "deactivate" : "reactivate";
      ctx.logger.verbose(
        `User's is being ${actionName}d in ${authProviderUserManagement.getType()} first...`,
      );

      try {
        const input = {
          orgID,
          orgUserID: userID,
          email: delta.loginID ?? user.loginID,
        };

        await (delta.archived
          ? authProviderUserManagement.disableUser(input)
          : authProviderUserManagement.enableUser(input));

        ctx.logger.verbose(`User ${actionName}d in ${authProviderUserManagement.getType()}.`);
      } catch (error) {
        ctx.logger.error(
          `Failed to ${actionName} user in ${authProviderUserManagement.getType()}.`,
          { error: CIDError.exposeErrorProperties(error) },
        );

        throw ApiResponse.serverError(error);
      }
    }

    // Check if user is updating cost centers
    if (costCenterIDs) {
      ctx.logger.verbose("considering user's costCenters");
      const costCenterList = await UserUtilities.getCostCentersByIDs(ctx, {
        orgID: ctx.user.orgID,
        costCenterIDs,
      });

      const costCenterDelta =
        // @ts-expect-error TS2345
        UserUtilities.determineCostCenterChanges(ctx, current.costCenters, costCenterList);

      if (costCenterDelta.changed) {
        delta.costCentersDifference = _.xorBy(
          costCenterDelta.costCenters,
          current.costCenters,
          "ID",
        );
        delta.costCenters = costCenterDelta.costCenters;
        current.costCenters = costCenterDelta.costCenters; // update in case they are setting a default in the same call
        updated = true;
        changes.push("costCenters");
      }
    }

    // handle default cost center change separately
    if (defaultCostCenterID) {
      // ignore no change
      const currentDefault = current?.defaultCostCenter?.ID;
      if (currentDefault != defaultCostCenterID) {
        ctx.logger.verbose("updating default cost center");
        const userCostCenters = current.costCenters;

        if (userCostCenters) {
          const match = userCostCenters.filter((costCenter) => {
            return costCenter.ID == defaultCostCenterID;
          });

          // There should only be one match
          if (match && match.length > 0) {
            ctx.logger.verbose("Setting default cost center", match[0]);
            delta.defaultCostCenter = _.clone(match[0]); // prevent $ref syntax
            updated = true;
            changes.push("defaultCostCenter");
          } else {
            ctx.logger.warn("Can not set default cost center that user does not belong to.");
          }
        }
      }
    }

    if (
      !_.isNil(travelPolicies) &&
      !_.isEqual(current.integrationInfo?.spotnana?.travelPolicies, travelPolicies)
    ) {
      updated = true;
      changes.push("travelPolicies");
      delta.travelPolicies = travelPolicies;
    }

    if (
      !_.isNil(spotnanaPersonaType) &&
      !_.isEqual(spotnanaPersonaType, current.integrationInfo?.spotnana?.persona)
    ) {
      updated = true;

      delta.spotnanaPersonaType = spotnanaPersonaType;
      delta.loginRestricted = loginRestricted;
      changes.push("spotnanaPersonaType", "loginRestricted");
    }

    if (updated) {
      ctx.logger.verbose("user changes", { changes, delta });
      return { changes, delta };
    } else {
      ctx.logger.verbose("no updatable fields changed");
      return;
    }
  }

  static async bulkRemoveRole_private(request: Api.IRequest, ctx: IContext): Promise<any> {
    try {
      const body = request.requestBody;
      const { orgID } = body;

      ctx.logger.verbose("body: ", body);

      const { users } = body;
      if (!users?.length) {
        ctx.logger.error("No data for update");
        throw ApiResponse.invalidRequest("No data for update");
      }
      const { users: usersForUpdate } = body;

      const usersObj = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: true,
        returnObject: true,
        useID: true,
      })) as Record<string, IUserWithData>;

      const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);

      for (const userID of usersForUpdate) {
        const userData = usersObj[userID];
        if (!userData) {
          ctx.logger.warn(`User with ID ${userID} not found`);
          continue;
        }

        const transformedUser = UserAdapter.transformUser(userData);

        userData.roles = userData.roles.filter((roleID) => roleID !== body.roleID);

        const updates = {
          orgID,
          loginID: transformedUser.loginID,
          ID: userData.ID,
          changes: "roles",
          roles: userData.roles,
        };

        const updateEvent = {
          entityType: "user",
          alias: ctx.alias || "stable",
          eventType: "update",
          data: updates,
          orgID,
          loginID: transformedUser.loginID,
          ID: transformedUser.ID,
          skip: true,
        } as unknown as IDBEventItem;

        await UserUtilities.projectAndPersistSnapshot(ctx, {
          event: updateEvent,
          userDBRecord: userData,
          isMultiEntityEnabled,
        });
      }

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("bulkUpdate error:", { error: err });
      // @ts-expect-error TS2339
      if (err?.statusCode) {
        throw err;
      }
      throw ApiResponse.serverError();
    }
  }

  static async bulkUpdate_private(request: Api.IRequest, ctx: IContext): Promise<any> {
    try {
      const { orgID, ID: ctxUserID, emailAddress } = ctx.user;
      const body = request.requestBody;
      if (!body?.users?.length) {
        ctx.logger.error("No data for update");
        throw ApiResponse.invalidRequest("No data for update");
      }
      const usersForUpdate = body.users;
      const usersObj = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: true,
        returnObject: true,
        useID: true,
      })) as Record<string, IUserWithData>;

      const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);

      const isEffectiveDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: ctxUserID, email: emailAddress },
        },
        "release-effective-approver",
      );

      for (const user of usersForUpdate) {
        const userData = usersObj[user.ID];
        if (!userData) {
          ctx.logger.warn(`User with ID ${user.ID} not found`);
          continue;
        }

        const transformedUser = UserAdapter.transformUser(userData);

        delete user.ID;
        const updates = {
          orgID,
          loginID: transformedUser.loginID,
          ID: userData.ID,
          changes: Object.keys(user),
          ...user,
        };

        if (isEffectiveDefaultApproverEnabled && user.defaultApprover) {
          const defaultApprover: DefaultApproverUpsertRequest = {
            orgID,
            userID: userData.ID,
            defaultApprover: {
              userID: userData.ID,
              defaultApproverID: user.defaultApprover.ID ?? null,
            },
          };

          await DefaultApproverAPI.defaultApproverUpsert(defaultApprover, ctx);
        }

        const updateEvent = {
          entityType: "user",
          alias: ctx.alias || "stable",
          eventType: "update",
          data: updates,
          orgID,
          loginID: transformedUser.loginID,
          ID: transformedUser.ID,
          skip: true,
        } as unknown as IDBEventItem;

        await UserUtilities.projectAndPersistSnapshot(ctx, {
          event: updateEvent,
          userDBRecord: userData,
          isMultiEntityEnabled,
        });
      }

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("bulkUpdate error:", { error: CIDError.exposeErrorProperties(err) });
      // @ts-expect-error TS2339
      if (err?.statusCode) {
        throw err;
      }
      throw ApiResponse.serverError();
    }
  }

  public static async updateAddress(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      let { ID: userID } = ctx.user;
      const { orgID } = ctx.user;
      if (ctx.callerHasAdminAccess() && request.queryParams?.userid) {
        userID = request.queryParams.userid;
      }

      const releaseCardReissuanceEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: userID },
        },
        "release-card-reissuance-backend",
      );

      if (!releaseCardReissuanceEnabled) {
        return ApiResponse.invalidRequest("This feature is not enabled for this organization");
      }

      const { isActive, cardReissuanceManagement } =
        await UserUtilities.isCardReissuanceReminderActiveByDate(
          ctx,
          orgID,
          "ui-approaching-new-expiration-spender",
        );

      if (!isActive) {
        return ApiResponse.invalidRequest("This feature is not enabled regarding the time range");
      }

      if (
        !cardReissuanceManagement ||
        cardReissuanceManagement.shippingPreference?.preference !==
          ShippingPreference.individual_verified
      ) {
        return ApiResponse.invalidRequest(
          "This feature is only available for orgs with individual verification, which this org does not have.",
        );
      }

      const addressUpdates = request.requestBody;

      const isOnlyVerification =
        Object.keys(addressUpdates).length === 1 &&
        Object.keys(addressUpdates).includes("isVerified");

      if (!isOnlyVerification && addressUpdates) {
        const validator = new Validators.AddressValidator();
        await validator.validate(addressUpdates);
      }

      const { user } = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID,
      });

      if (!user) {
        return ApiResponse.notFound();
      }

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user });
      if (!opPermitted) {
        return ApiResponse.forbidden();
      }

      if (user.billingAddress?.isVerified) {
        return ApiResponse.invalidRequest(
          "Address is already verified. The user cannot change it.",
        );
      }

      if (user.billingAddress?.isChanged) {
        return ApiResponse.invalidRequest("Address is already changed");
      }

      if (!isOnlyVerification) {
        const hrisUtils = new HRISUtils(ctx);

        const isHRConnectToggleEnabled = await hrisUtils.checkFeatureFlag(orgID);

        if (isHRConnectToggleEnabled) {
          await hrisUtils.unlinkFields({ userID, unlinkedFields: ["BILLING_ADDRESS"] });
        }
      }

      const event = {
        ...user,
        billingAddress: {
          ...addressUpdates,
          isVerified: Object.keys(addressUpdates).includes("isVerified")
            ? addressUpdates.isVerified
            : true,
          isChanged: user.billingAddress?.isChanged || !isOnlyVerification,
          timestamp: new Date().toISOString(),
        },
      } as IUser;

      await UserUtilities.addUserEvent(ctx, {
        param: event,
        eventType: "update",
        skipEvent: false,
      });

      ctx.params?.metricEvents?.cardRenewalAddressVerified(userID, {
        "shipping address verification": isOnlyVerification
          ? "current address confirmed"
          : "address updated",
      });

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Failed update user address", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  public static async updateIncrementalInfo(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse<{ sanctionStatus: string }>> {
    const validator = new Validators.RequestValidator(swagger.definitions, "UserIncrementalInfo");
    await validator.validate(request.requestBody);
    try {
      const { DOB, homeAddress } = request.requestBody as Required<
        Pick<IUser, "DOB" | "homeAddress">
      >;

      const orgID = UserUtilities.getSafeOrgID(request, ctx);
      const userID = ctx.user.ID;

      // get the current projection
      const { user } = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID,
      });

      if (!user) {
        throw ApiResponse.notFound();
      }

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user });
      if (!opPermitted) {
        throw ApiResponse.forbidden();
      }

      const canFillIncrementalInfo =
        user.sanctionStatus === SanctionStatus.IncrementalInfoRequested ||
        (user.sanctionStatus === SanctionStatus.Screened && (!user.DOB || !user.homeAddress));

      if (!canFillIncrementalInfo) {
        throw ApiResponse.invalidRequest(
          "Can only provide additional sanction screening information when requested to do so or when missing required information",
        );
      }

      const isAllowedCountry = CountryValidator.isValid(homeAddress.country);

      ctx.logger.info("SANCTION SCREENING - Starting incremental info processing", {
        userID,
        orgID,
        currentSanctionStatus: user.sanctionStatus,
        country: homeAddress.country,
        isAllowedCountry,
        hasDOB: !!DOB,
        hasHomeAddress: !!homeAddress,
        homeAddressDetails: {
          address1: homeAddress.address1,
          city: homeAddress.city,
          state: homeAddress.state,
          postalCode: homeAddress.postalCode,
          country: homeAddress.country,
        },
      });

      const isUpdateScreened = user.sanctionStatus === SanctionStatus.Screened && isAllowedCountry;

      ctx.logger.info("SANCTION SCREENING - Processing logic decision", {
        userID,
        isUpdateScreened,
        reason: isUpdateScreened
          ? "User already screened and country is allowed - maintaining Screened status"
          : "User needs sanction status update based on country validation",
      });

      if (isUpdateScreened) {
        user.sanctionStatus = SanctionStatus.Screened;

        ctx.logger.info("SANCTION SCREENING - User status maintained as Screened", {
          userID,
          previousStatus: SanctionStatus.Screened,
          newStatus: user.sanctionStatus,
          action: "No status change - user already screened with valid country",
        });

        ctx.logger.info("SANCTION SCREENING - Adding user event", {
          userID,
          eventType: "update",
          sanctionStatus: user.sanctionStatus,
          hasDOB: !!DOB,
          hasHomeAddress: !!homeAddress,
        });

        await UserUtilities.addUserEvent(ctx, {
          param: {
            ...user,
            DOB,
            homeAddress,
            sanctionStatus: user.sanctionStatus,
          },
          eventType: "update",
          skipEvent: false,
        });

        ctx.logger.info("SANCTION SCREENING - Process completed successfully (Screened user)", {
          userID,
          finalStatus: user.sanctionStatus,
          action: "Returning NoContent - no further processing needed",
        });

        return ApiResponse.ok({ sanctionStatus: user.sanctionStatus });
      }

      const previousStatus = user.sanctionStatus;

      user.sanctionStatus = isAllowedCountry
        ? SanctionStatus.IncrementalInfoCollected
        : SanctionStatus.RegionBlocked;

      ctx.logger.info("SANCTION SCREENING - User status updated", {
        userID,
        previousStatus,
        newStatus: user.sanctionStatus,
        countryValidation: isAllowedCountry ? "PASSED" : "FAILED",
        reason: isAllowedCountry
          ? "Country is allowed - setting to IncrementalInfoCollected"
          : "Country is blocked - setting to RegionBlocked",
      });

      const users = [
        {
          ID: userID,
          sanctionStatus: user.sanctionStatus,
        },
      ] as UserSanctionStatus[];

      ctx.logger.info("SANCTION SCREENING - Updating user segments", {
        userID,
        sanctionStatus: user.sanctionStatus,
        segmentsToUpdate: users.length,
      });

      await UserSanctionLock.updateAllUserSegments(users, ctx);

      await UserUtilities.addUserEvent(ctx, {
        param: {
          ...user,
          DOB,
          homeAddress,
          sanctionStatus: user.sanctionStatus,
        },
        eventType: "update",
        skipEvent: false,
      });

      ctx.logger.info("SANCTION SCREENING - User segments updated successfully", {
        userID,
        sanctionStatus: user.sanctionStatus,
      });

      return ApiResponse.ok({ sanctionStatus: user.sanctionStatus });
    } catch (error) {
      if (ApiResponse.isApiResponse(error)) {
        ctx.logger.error("SANCTION SCREENING - API Error occurred", {
          userID: ctx.user?.ID,
          errorType: (error as Error).constructor.name,
          errorMessage: (error as Error).message,
          statusCode: (error as any).statusCode,
        });
        throw error;
      }

      ctx.logger.error("SANCTION SCREENING - Unexpected error occurred", {
        userID: ctx.user?.ID,
        error: CIDError.exposeErrorProperties(error as Error),
        action: "Throwing server error response",
      });
      throw ApiResponse.serverError(error as Error);
    }
  }
}
