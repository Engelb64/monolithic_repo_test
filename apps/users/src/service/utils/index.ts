import { DocumentClient } from "aws-sdk/clients/dynamodb";
import type { Operation } from "fast-json-patch";
import _ from "lodash";
import moment from "moment";
import { v4 } from "uuid";

import { extract, inject, overrideService, type IInjection } from "@core/cache-injector";
import {
  CardReissuedReasonCode,
  CardStatus,
  CardStatusCodes,
  type ICard,
  type IComdataCustomerID,
} from "@core/cards-sdk";
import { CostCenters, SortStatuses, type ICostCenter, type IOrganization } from "@core/center-sdk";
import type { IPolicyRuleRecord } from "@core/center-sdk/src/policies/IPolicy";
import {
  AccessChecker,
  ApiResponse,
  AWSUtils,
  CIDError,
  Constraints,
  FeatureTogglesV2,
  isSystemRole,
  isUUID,
  isValidEmail,
  ITravelArrangerScope,
  ITravelArrangerUserTypes,
  MAX_CUSTOMIZABLE_ROLES,
  Permissions,
  RoleCode,
  Time,
  UserAdapter,
  Utils,
  type Api,
  type CardReissuanceManagement,
  type IApiResponse,
  type IContext,
  type IDeviceToken,
  type IEntityReference,
  type IPaginatedResponse,
  type ITravelArrangerOfInfo,
  type IUser,
  type IUserEventData,
  type IUserReference,
  type IUserWithData,
} from "@core/common";
import { RenewalStatus } from "@core/common/src/interfaces/CardReissuance";
import { type TSanctionStatus } from "@core/common/src/interfaces/User";
import {
  getDBClient,
  getEventStore,
  isRetryableError,
  SortDirection,
  type IDBEventItem,
  type IDBReadOptions,
  type IWriteItem,
} from "@core/dynamodb";
import type { FeatureFlags } from "@core/feature-flags/src/server/ports/flags";
import type { IProcessorProxyClient } from "@core/processor-client";

import { Cognito } from "../cognito";
import { USERS_TABLE } from "../Types";
import { UserProjector } from "../userProjector";
import {
  type AddCreateUserAndAddCostCenterEventsInput,
  type AddPatchEventInput,
  type AddUserEventInput,
  type CountUsersByOrgIDInput,
  type CreateEndpointInput,
  type CreatePlatformEndpointSNSInput,
  type ExtractUserIDsByTravelArrangerInput,
  type FronteggUser,
  type GetCostCentersByIDsInput,
  type GetEventsByEntityPerOrgSinceInput,
  type GetLatestUsersOfInput,
  type GetPageParamsInput,
  type GetPaginationDataFromDynamoDBInput,
  type GetUserByLoginIDInput,
  type GetUserEventsSinceInput,
  type GetUserProjectionInput,
  type GetUsersByLoginIDsInput,
  type GetUsersByOrgIDInput,
  type GetUsersByTmcExternalIdsInput,
  type GetUsersReferencesInput,
  type HandleExternalEventInput,
  type IResetPasswordToken,
  type IUserRole,
  type ProjectUserSnapshotInput,
  type UserEventItemParams,
  type ValidatePhoneResult,
} from "./types";

import TransactWriteItemsInput = DocumentClient.TransactWriteItemsInput;
import DurationConstructor = moment.unitOfTime.DurationConstructor;

type IRequest = Api.IRequest;

type ProjectAndPersistSnapshotInput = {
  event: IDBEventItem;
  isMultiEntityEnabled: boolean;
  userDBRecord: IUserWithData;
};

export const validCharacters = new RegExp(/^[a-z' -]+$/i);
export const supportEmailRegex =
  /^otp\+[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}@getcenter\.com$/i;

export const LOOK_BACK_WINDOW_SECONDS = 10;
const RESET_TOKENS_TABLE = "ResetPasswordTokens";
const EVENT_STORE_TABLE = "EventStore";
export const CARD_REISSUANCE_MANAGEMENT_TABLE = "card-reissuance-management";

export const CHARACTER_LIMIT = {
  firstName: 15,
  lastName: 20,
} as const;

export const ALLOWED_IMPORT_SERVICES = new Set([
  "synthetic-user-id",
  "SFTP_SERVICE",
  "sftp-service@centerid.com",
]);

export const FRONTEGG_USER_UNLOCKED = "frontegg.user.unlocked";
export const FRONTEGG_USER_LOCKED = "frontegg.user.locked";

export class UserEventItem implements IDBEventItem {
  constructor(param: UserEventItemParams) {
    this.key = param.key;
    this.timeStamp = param.timeStamp;
    this.entityType = param.entityType;
    this.eventType = param.eventType;
    this.data = param.data;
    this.orgID = param.orgID;
    this.loginID = param.loginID;
    this.skip = param?.skip;
  }

  key: string;
  timeStamp: string;
  entityType: string;
  eventType: string;
  data: any;
  loginID: string;
  orgID: string;
  skip?: boolean;
}

export const areNotificationsDisabled = async (ctx: IContext, user: IUser) => {
  return (
    (await ctx.params!.featureFlags!.getFlagValue(
      {
        organization: { key: user.orgID },
        user: { key: user.ID, email: user.emailAddress },
      },
      "kill-switch-disable-notifications",
    )) ?? false
  );
};

const resourceFromPermission = (permission: {
  resourceCode: string;
  name?: string;
  resource?: string;
}) => ({
  name: permission.name ?? null,
  resourceCode: permission.resourceCode,
  resource: permission.resource ?? null,
});

const profileRoleFromUserRole = (userRole: IUserRole) => ({
  role: userRole.role,
  name: userRole.name ?? null,
  resources: _.map(userRole.permissions, resourceFromPermission),
});

const mapSortFieldToIndex: Record<string, { indexName: string; sortField?: string }> = {
  defaultCostCenter: {
    indexName: "orgID-defaultCostCenter-index",
    sortField: "defaultCostCenterName",
  },
  defaultApprover: {
    indexName: "orgID-defaultApprover-index",
    sortField: "defaultApproverName",
  },
  fullName: {
    indexName: "orgID-fullName-index",
  },
};

const cacheInjectorIndexedAttributesMap = {
  orgID: "orgID",
  ID: "key",
  key: "key",
  archived: "archived",
  firstName: "firstName",
  lastName: "lastName",
  avatarBackgroundColor: "avatarBackgroundColor",
  avatarURI: "avatarURI",
  loginID: "emailAddress",
  emailAddress: "emailAddress",
  roles: "roles",
  defaultApprover: "defaultApprover",
  integrationInfo: "integrationInfo",
} as const;

type TimelineTypes =
  | "ui-did-receive-card"
  | "ui-approaching-new-expiration-admin"
  | "ui-set-shipping-preference-edit"
  | "ui-set-shipping-preference-selection"
  | "ui-new-expiration-detected"
  | "ui-card-renewal-notification"
  | "ui-approaching-new-expiration-spender";

export class UserUtilities {
  static getSortFieldName(sortField: string) {
    return mapSortFieldToIndex[sortField]?.sortField || sortField;
  }

  static isReversedOffset(offset?: string): boolean {
    if (offset) {
      const segments = offset.split("|");

      return segments.at(-1)?.toLowerCase() === "reversed";
    }

    return false;
  }

  static getPageParams(ctx: IContext, { offset, sortField, sortDirection }: GetPageParamsInput) {
    let isReversedParam = false; // is the offset a previousOffset?
    let transformedSortDirection = sortDirection;
    const segments = offset?.split("|");
    const sortFieldName = UserUtilities.getSortFieldName(sortField);
    if (!segments)
      return {
        isReversedParam,
        sortDirection,
      };
    const transformedOffset: {
      orgID: string;
      key?: string;
    } = {
      orgID: ctx.user.orgID,
    };

    const [firstSegment, secondSegment] = segments;
    if (segments.length > 1) {
      isReversedParam = UserUtilities.isReversedOffset(offset);
      if (segments.length > 2 || (segments.length === 2 && !isReversedParam)) {
        transformedOffset[sortFieldName] = firstSegment;
        transformedOffset.key = secondSegment;
      } else {
        transformedOffset.key = firstSegment;
      }
    } else {
      transformedOffset.key = firstSegment;
    }
    if (isReversedParam) {
      transformedSortDirection =
        sortDirection === SortDirection.ASC ? SortDirection.DESC : SortDirection.ASC;
    }

    return {
      offset: transformedOffset,
      sortDirection: transformedSortDirection,
      sortFieldName,
    };
  }

  static getPaginationDataFromDynamoDB(
    ctx: IContext,
    { data, sortField, offsetQueryParam, realQuerySize }: GetPaginationDataFromDynamoDBInput,
  ): IPaginatedResponse<IUser> {
    const res = {
      items: [],
      pagination: {
        first: null,
        limit: -1,
        next: null,
        offset: null,
        pages: 0,
        previous: null,
        previousOffset: null,
        totalItems: 0,
      },
    };
    if (!data?.length) {
      return res;
    }
    const isReversed = UserUtilities.isReversedOffset(offsetQueryParam);
    const sortFieldName = UserUtilities.getSortFieldName(sortField);

    const haveOffsetInQuery = offsetQueryParam || false;
    let offset: string | null = null;
    let backOffset: string | null = null;
    let lastItemShift = 1;
    let firstItemShift = 0;

    // We expect results in reversed order when going backwards, reversing them again to make it look like usual results
    if (isReversed) {
      data.reverse();
    }

    const buildOffset = (user?: IUser) => {
      if (!user) return null;

      return `${user[sortFieldName]}|${user["key"]}`;
    };

    if (data.length === realQuerySize) {
      // We have our requested size + 1, it's not a last page
      ctx.logger.verbose("More items are available");

      if (isReversed) {
        offset = buildOffset(data.at(-1));

        if (haveOffsetInQuery) {
          backOffset = buildOffset(data[1]);
          firstItemShift = 1;
          lastItemShift = 0;
        }
      } else {
        offset = buildOffset(data.at(-2));

        if (haveOffsetInQuery) {
          backOffset = buildOffset(data[0]);
        }
      }
    } else {
      ctx.logger.verbose("No more items are available");
      lastItemShift = 0;

      if (data.length !== 0) {
        if (isReversed) {
          offset = buildOffset(data.at(-1));
        } else {
          if (haveOffsetInQuery) {
            backOffset = buildOffset(data[0]);
          }
        }
      }
    }

    const formattedResults: IUser[] = Array.from({
      length: data.length - lastItemShift - firstItemShift,
    });

    // Removing last item from the response because we are requesting one extra item to check for last page
    // Should be a bit faster then forEach and push
    for (let i = firstItemShift; i < data.length - lastItemShift; i++) {
      const item = data[i];
      if (item) {
        formattedResults[i - firstItemShift] = item;
      }
    }
    return {
      items: formattedResults,
      pagination: {
        first: null,
        limit: -1,
        next: null,
        offset,
        pages: 0,
        previous: null,
        previousOffset: backOffset,
        totalItems: 0,
      },
    };
  }

  // get orgID and only let CR provide it as a query param
  static getSafeOrgID(request: IRequest, ctx: IContext): string {
    // never use the orgID from a user with CR credentials
    if (!ctx.user.hasRole(RoleCode.CR)) {
      return ctx.user.orgID;
    }

    const orgID = request.queryParams?.orgid;
    if (!orgID) {
      throw ApiResponse.parameterRequired("orgid");
    }

    return orgID;
  }

  static generateStrongPassword(): string {
    return Utils.newID().slice(0, 10) + "Xx9!"; // satisfy upper/lower/number/special symbol requirements
  }

  static async writeEventAndSnapshot(events: IDBEventItem[], ctx: IContext): Promise<void> {
    const params: TransactWriteItemsInput = { TransactItems: [] };
    try {
      const eventStore = getEventStore(ctx);
      await eventStore.writeEvents(events, ctx);
    } catch (err) {
      ctx.logger.warn("Unable to writeEventAndSnapshot", { params, error: err });
      throw err;
    }
  }

  static determineCostCenterChanges(
    ctx: IContext,
    currentCostCenters: IEntityReference[],
    costCenterList: IEntityReference[],
  ): { changed: boolean; costCenters: IEntityReference[] } {
    const result: { changed: boolean; costCenters: IEntityReference[] } = {
      costCenters: [],
      changed: false,
    };

    if (costCenterList.length) {
      const userCostCenterList: IEntityReference[] = structuredClone(currentCostCenters) || [];

      const removedCostCenters: IEntityReference[] = [];

      costCenterList.forEach(function (costCenter) {
        const commonCC = _.find(userCostCenterList, function (ucc) {
          return costCenter.ID === ucc.ID;
        });

        if (!commonCC) {
          ctx.logger.verbose(`Adding cost center ${costCenter.name}`, costCenter);
          userCostCenterList.push({ ID: costCenter.ID, name: costCenter.name });
          result.changed = true;
        }
      });

      // We need to find cost centers that has been removed from user's cost centers list
      userCostCenterList.forEach(function (userCostCenter) {
        const commonCC = _.find(costCenterList, function (cc) {
          return userCostCenter.ID === cc.ID;
        });

        if (!commonCC) {
          ctx.logger.verbose("Removing cost center...", userCostCenter);
          removedCostCenters.push(userCostCenter);
          result.changed = true;
        }
      });

      // Once we have all the cost centers to be removed, we will remove them one by one
      removedCostCenters.forEach(function (removedCC) {
        const indexToBeDeleted = _.findIndex(userCostCenterList, function (ucc) {
          return ucc.ID === removedCC.ID;
        });

        if (indexToBeDeleted > -1) {
          // Remove the cost center from user's cost center list
          userCostCenterList.splice(indexToBeDeleted, 1);
        }
      });

      result.costCenters = userCostCenterList;
    }
    return result;
  }

  /**
   * Project the event over the given user and persist the snapshot
   * @param event - event to project
   * @param userDBRecord - current user record in DB
   * @param ctx
   */
  static async projectAndPersistSnapshot(
    ctx: IContext,
    { event, userDBRecord, isMultiEntityEnabled = false }: ProjectAndPersistSnapshotInput,
  ) {
    const db = getDBClient(ctx);
    let users: IUserWithData[];
    const current = (userDBRecord?.data ?? userDBRecord) as IUser;
    await Utils.retry(
      async () => {
        try {
          users = await db.read(USERS_TABLE, {
            indexName: "loginID-index",
            key: { loginID: current.loginID },
            ...(isMultiEntityEnabled && { filter: { orgID: current.orgID } }),
          });

          if (users.length === 0) {
            // TODO: generate record
            throw ApiResponse.notFound();
          }
          if (users.length > 1) {
            ctx.logger.error(`Multiple Users records found with loginID ${current.loginID}`, users);
            throw ApiResponse.serverError();
          }
          users = UserAdapter.transformUsers(users as unknown as IUserWithData[]);
        } catch (err) {
          ctx.logger.error(`Failed to retrieve user with loginID ${current.loginID}`, {
            error: CIDError.exposeErrorProperties(err),
          });
          throw ApiResponse.serverError(err);
        }
        const projector: UserProjector = new UserProjector(ctx);
        let [record] = users;
        if (!record) {
          throw ApiResponse.notFound();
        }

        record.data = await projector.project(structuredClone(record), [event]);

        record = UserAdapter.transformRecord(record);
        await db.write({
          tableName: USERS_TABLE,
          itemToPut: record,
          conditions: { timeStamp: record.timeStamp },
        });
        return record;
      },
      (ex) => isRetryableError(ex),
    );
  }

  static async projectUser(ctx: IContext, events: IDBEventItem[]) {
    const projector = new UserProjector(ctx);
    return await projector.project({}, events);
  }

  // transactional write to ensure we get a user-create event, as well as any costCenter-addUser events written
  static async addCreateUserAndAddCostCenterEvents(
    ctx: IContext,
    { userEventData, isImport = false, timeStamp }: AddCreateUserAndAddCostCenterEventsInput,
  ): Promise<UserEventItem> {
    const events: UserEventItem[] = [];
    // set timestamps when we have the collection created
    const bogusTimeStamp = "never";
    const createUserEvent = {
      key: userEventData.orgID,
      timeStamp: bogusTimeStamp,
      entityType: "user",
      eventType: "create",
      data: userEventData,
      orgID: userEventData.orgID,
      loginID: userEventData.loginID,
      immediate: "user",
      costCenters: userEventData.costCenters?.map(({ ID }) => ({ ID })),
    } as UserEventItem;
    if (isImport) createUserEvent.skip = true;
    events.push(createUserEvent);

    // make sure timeStamps are unique
    const ts = timeStamp ? moment(timeStamp) : moment.utc();
    for (const event of events) {
      event.timeStamp = ts.toISOString();
      const id = event.data.costCenterID || event.data.ID;
      // @ts-expect-error TS2339
      event.entityIDTimeStamp = `${id}|${event.timeStamp}`;
      ts.add(1, "ms");
    }

    // do a transactional write so we get both events or neither (atomic)
    ctx.logger.verbose(
      `starting transactional write for createUser and ${
        events.length - 1
      } costCenter-addUser events`,
    );
    await UserUtilities.writeEventAndSnapshot(events, ctx);
    return createUserEvent;
  }

  // add user event into the table
  static async addUserEvent(
    ctx: IContext,
    { param, eventType, skipEvent = false }: AddUserEventInput,
  ): Promise<UserEventItem> {
    if (!param.orgID || !param.loginID) {
      throw ApiResponse.invalidRequest("orgID and loginID are required");
    }

    const event: UserEventItem = new UserEventItem({
      key: param.orgID,
      timeStamp: new Date().toISOString(),
      entityType: "user",
      eventType,
      data: param,
      orgID: param.orgID,
      loginID: param.loginID,
    });
    if (skipEvent) {
      event.skip = true;
    }
    ctx.logger.verbose(`Adding ${eventType} event...`, event);

    try {
      await getEventStore(ctx).writeEvent(event, ctx);
      return event;
    } catch (err) {
      ctx.logger.error("Unable to add user event!", { error: CIDError.exposeErrorProperties(err) });
      throw ApiResponse.serverError(err);
    }
  }

  static async getResetPasswordToken(ctx: IContext, loginID: string): Promise<IResetPasswordToken> {
    ctx.logger.verbose(`Getting reset password token for user ${loginID}`);
    const db = getDBClient(ctx);
    try {
      const token = await db.get<IResetPasswordToken>(RESET_TOKENS_TABLE, { loginID });
      if (Array.isArray(token)) {
        ctx.logger.error(`Multiple reset password tokens found for user ${loginID}`);
        throw ApiResponse.serverError();
      }
      return token;
    } catch (err) {
      ctx.logger.error(`Failed to retrieve reset password token for user ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async setResetPasswordToken(ctx: IContext, loginID: string, expiresAt: number) {
    ctx.logger.verbose(`Setting reset password token for user ${loginID}`);

    const db = getDBClient(ctx);
    const code = v4();
    try {
      await db.write({
        tableName: RESET_TOKENS_TABLE,
        itemToPut: { loginID, code, expiresAt },
      });
      return code;
    } catch (err) {
      ctx.logger.error(`Error setting reset password token for user ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async clearResetPasswordToken(ctx: IContext, loginID: string) {
    ctx.logger.verbose(`Removing reset password token for user ${loginID}`);

    const db = getDBClient(ctx);
    try {
      return await db.write({
        tableName: RESET_TOKENS_TABLE,
        keyToDelete: { loginID },
      });
    } catch (err) {
      ctx.logger.error(`Error removing reset password token for user ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  /*
   * @deprecated
   * Will be removed after we completely migrate all service to use cloud-libs UserAuthorizer.
   * This method is duplicated in cloud-libs/cid-service/src/classes/UserAuthorizer.
   * Please copy all new changes from this method if there will be any.
   */
  static formatUserForReturn(
    userToFormat: IUser,
    props: string[] = [],
    omitProps: string[] = [],
  ): IUser {
    let user = userToFormat;
    if (props?.length) {
      // Always add ID to requested props just in case
      if (!props.includes("ID")) {
        props.push("ID");
      }

      user = _.pick(user, props) as IUser;
    }

    // return card ID's so they get correctly encrypted
    if (Array.isArray(user.cards) && user.cards.length > 0) {
      const results: { ID: string }[] = [];
      user.cards.forEach((id: string | { ID: string }) => {
        if (typeof id === "string") {
          results.push({ ID: id });
        } else {
          results.push(id);
        }
      });
      user.cards = results;
    }

    if (user["changes"]) {
      delete user["changes"];
    }

    if (user.billingAddress) {
      const isNullBillingAddress = Object.keys(user.billingAddress).every((item) => {
        return user.billingAddress?.[item] === null;
      });
      if (isNullBillingAddress) {
        delete user.billingAddress;
      } else {
        Object.keys(user.billingAddress).forEach((item) => {
          if (user.billingAddress?.[item] === null) {
            user.billingAddress[item] = "";
          }
        });
      }
    }

    if (omitProps?.length) {
      for (const prop of omitProps) {
        _.unset(user, prop);
      }
    }

    // Add defaults to user
    user = UserUtilities.addDefaults(user) as IUser;

    return user;
  }

  static async getUserByID(userID: string, ctx: IContext): Promise<IUser> {
    ctx.logger.verbose("Getting user from DB...");

    const { user } = await UserUtilities.getUserProjection(ctx, {
      orgID: ctx.user.orgID,
      userID,
      updateSnapshot: false,
    });

    if (!user) {
      throw ApiResponse.notFound();
    }

    //Add the feature toggles for this user.
    user.toggles = await FeatureTogglesV2.getForUser(user, ctx);

    // Add the feature flags for this user using new system
    user.featureFlags = await ctx.params?.featureFlags?.getAllFlags({
      organization: { key: user.orgID },
      user: { key: user.ID, email: user.loginID },
    });

    ctx.logger.verbose("Adding new feature flags", user.featureFlags);
    // Merge old and new feature flags into single list for clients
    user.toggles = [
      ...(user.toggles ?? []),
      ...Object.keys(user.featureFlags ?? {}).filter((flag) => user.featureFlags?.[flag]),
    ];

    return user;
  }

  static async getUserSnapshot(userID: string, ctx: IContext): Promise<IUserWithData> {
    ctx.logger.verbose("Getting user from DB...");

    try {
      const db = getDBClient(ctx);
      return await db.get(USERS_TABLE, { key: userID });
    } catch (err) {
      ctx.logger.error(`Failed to retrieve user with ID ${userID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  /**
   * if they have full org access then keys will be undefined
   * @param ctx
   *
   **/

  static async getScopedUserKeys(ctx: IContext): Promise<string[] | undefined> {
    let keys: string[] | undefined;

    const orgAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [
        RoleCode.FM,
        RoleCode.EA,
        RoleCode.TM,
        RoleCode.travelArranger,
        RoleCode.insightsViewer,
      ],
      permissions: [Permissions.users.read, Permissions.users.edit],
    });

    if (orgAccess) {
      keys = undefined;
    } else {
      const { ID, defaultApprover, delegateOf, travelArrangerOf, travelArrangerOfInfo, orgID } =
        ctx.user;
      const approver = defaultApprover?.ID;
      const delegates = _.map(delegateOf, "ID");
      let travelers: string[] = [];
      if (!ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
        travelers = _.map(travelArrangerOf, "ID");
      } else if (!_.isEmpty(travelArrangerOfInfo)) {
        const travelersFromTravelArrangerOfInfo =
          await UserUtilities.extractUserIDsByTravelArranger(ctx, {
            user: ctx.user,
            orgID,
          });

        travelers = travelersFromTravelArrangerOfInfo?.map(({ ID: travelerID }) => travelerID);
      }
      keys = _.without([ID, approver, delegates, travelers].flat(), undefined) as string[];
    }
    return keys;
  }

  static async getCostCentersByIDs<T = ICostCenter>(
    ctx: IContext,
    { orgID, costCenterIDs, mapper }: GetCostCentersByIDsInput<T>,
  ): Promise<T[]> {
    ctx.logger.verbose("Getting all the cost centers for the user's org");
    const orgCostCenters = await UserUtilities.getCostCentersForOrg(orgID, ctx);

    ctx.logger.verbose("Checking if all the cost center IDs are valid...");
    ctx.logger.verbose("Cost center IDs:", orgCostCenters);
    const filteredCostCenters: ICostCenter[] = [];

    if (orgCostCenters) {
      costCenterIDs.forEach((costCenterID) => {
        const costCenter = _.find(orgCostCenters, (cc) => cc.ID === costCenterID);

        if (!costCenter)
          throw ApiResponse.invalidRequest(`Cost center ID ${costCenterID} is invalid.`);
        filteredCostCenters.push(costCenter);
      });
      ctx.logger.verbose("Filtered cost centers:", filteredCostCenters);

      if (typeof mapper === "function") {
        return filteredCostCenters.map(mapper);
      }

      return filteredCostCenters as T[];
    } else {
      ctx.logger.verbose("No cost center found for the org.");
      return [];
    }
  }

  static async getCostCentersForOrg(orgID: string, ctx: IContext): Promise<ICostCenter[]> {
    const request = Utils.getLambdaServiceRequest("costcenters", 3, 0, "GET", "/v3.0/private", ctx);
    request.queryParams = { orgid: orgID };
    try {
      const response = await request.send();
      ctx.logger.verbose("Cost centers retrieved:", response);
      return response;
    } catch (err) {
      ctx.logger.error("Failed to get cost centers.", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async updateUserSanctionStatus(
    ctx: IContext,
    userID: string,
    newStatus: TSanctionStatus,
  ): Promise<void> {
    ctx.logger.verbose("Updating user's sanction status...");

    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/users/sanction/status",
      ctx,
    );
    try {
      request.body = [
        {
          sanctionStatus: newStatus,
          ID: userID,
        },
      ];
      const response = await request.send();
      return response;
    } catch (err) {
      ctx.logger.error("Failed to update user's sanction status.", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async getAllUsersByLoginID(ctx: IContext, loginID: string): Promise<IUser[]> {
    const lowerCaseLoginID = loginID.toLowerCase();
    ctx.logger.verbose(`Getting users by ${loginID} from DB...`);

    try {
      const db = getDBClient(ctx);
      const users: { data: IUser }[] = await db.read(USERS_TABLE, {
        indexName: "loginID-index",
        key: { loginID: lowerCaseLoginID },
      });

      return UserAdapter.transformUsers(users as unknown as IUserWithData[]);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode === 404) {
        throw err;
      }
      ctx.logger.error(`Failed to retrieve users by ID ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async getUserByLoginID(
    ctx: IContext,
    { loginID, withToggles = true, orgID, isMultiEntityEnabled = false }: GetUserByLoginIDInput,
  ): Promise<IUser> {
    const lowerCaseLoginID = loginID.toLowerCase();
    ctx.logger.verbose(`Getting user ${loginID} from DB...`);

    if (isMultiEntityEnabled && !orgID) {
      throw ApiResponse.invalidRequest("Missing orgID");
    }

    try {
      const db = getDBClient(ctx);
      const dbUsers = await db.read<IUserWithData>(USERS_TABLE, {
        indexName: "loginID-index",
        key: { loginID: lowerCaseLoginID },
      });
      const users = UserAdapter.transformUsers(dbUsers);
      if (users.length === 0) {
        throw ApiResponse.notFound();
      }
      if (users.length > 1 && !isMultiEntityEnabled) {
        ctx.logger.error(`Multiple Users records found with ID ${loginID}`, users);
        throw ApiResponse.serverError();
      }

      let [user] = users;
      if (!user) {
        throw ApiResponse.notFound();
      }

      //Check that user org has multiEntity flag
      const isMultiEntityEnabledForOrg = await FeatureTogglesV2.orgHasToggle(
        user.orgID,
        "multiEntity",
        ctx,
      );

      if (isMultiEntityEnabled) {
        if (!isMultiEntityEnabledForOrg) {
          throw ApiResponse.invalidRequest(
            `User with loginID ${loginID} already exists in organization without multiEntity flag.`,
          );
        }

        user = users.find((u) => u.orgID === orgID);
        user = user ? UserAdapter.transformUser(user as IUserWithData) : user;
        if (!user) {
          throw ApiResponse.notFound();
        }
      }

      if (user && withToggles) {
        user.toggles = await FeatureTogglesV2.getForUser(user, ctx);
      }
      return user;
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode === 404) {
        throw err;
      }
      ctx.logger.error(`Failed to retrieve user with ID ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async getBatchUsersByIDs(
    ctx: IContext,
    keys: unknown[],
    includeArchived = false,
  ): Promise<IUser[]> {
    ctx.logger.verbose("Getting batch users from DB...");
    const partitionKeys = keys
      .filter((key) => key && typeof key === "string")
      .map((id) => ({ key: id }) as { key: string });

    const db = getDBClient(ctx);
    try {
      const users: IUser[] = [];
      await Utils.forEachBatch(
        partitionKeys,
        async (items: { key: string }[]) => {
          const result: IUser[] = [];
          for (const key of items) {
            const user = await db.get<IUserWithData>(USERS_TABLE, key);
            if (user) {
              ctx.logger.verbose(`User ${user?.ID} retrieved.`);
              result.push(UserAdapter.transformUser(user));
            }
          }
          let usersChunk = result.filter((user) => user.orgID === ctx.user.orgID);
          if (!includeArchived) {
            usersChunk = usersChunk.filter((user) => !user.archived);
          }
          if (Array.isArray(usersChunk)) {
            users.push(...usersChunk);
          }
        },
        100,
      );
      return users;
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async getUsersByLoginIDs(
    ctx: IContext,
    { loginIDs, withToggles = true, orgID, isMultiEntityEnabled = false }: GetUsersByLoginIDsInput,
  ): Promise<IUser[]> {
    try {
      const res = await Promise.allSettled(
        loginIDs.map(async (loginID) => {
          const lowerCaseLoginID = loginID?.toLowerCase();
          ctx.logger.verbose(`Getting user ${loginID} from DB...`);

          if (isMultiEntityEnabled && !orgID) {
            throw ApiResponse.invalidRequest("Missing orgID for multi-entity request");
          }

          const db = getDBClient(ctx);
          const dbUsers = await db.read<IUser>(USERS_TABLE, {
            indexName: "loginID-index",
            key: { loginID: lowerCaseLoginID },
          });
          const users = UserAdapter.transformUsers(dbUsers);
          if (users.length === 0) {
            throw ApiResponse.notFound();
          }
          if (users.length > 1 && !isMultiEntityEnabled) {
            ctx.logger.error(`Multiple Users records found with ID ${loginID}`, users);
            throw ApiResponse.serverError();
          }

          let user = users.at(0);

          if (!user) {
            throw ApiResponse.notFound();
          }

          if (isMultiEntityEnabled) {
            user = users.find((u) => u.orgID === orgID);
            ctx.logger.verbose("user after orgID find: ", user);

            user &&= UserAdapter.transformUser(user as IUserWithData);
            if (!user) {
              throw ApiResponse.notFound();
            }
          }

          if (withToggles) {
            user.toggles = await FeatureTogglesV2.getForUser(user, ctx);
          }

          return user as IUser;
        }),
      );

      const fulfilled = res.reduce<IUser[]>((acc, r) => {
        if (r.status === "fulfilled" && r.value) {
          acc.push(r.value);
        }
        return acc;
      }, []);

      return fulfilled;
    } catch (err) {
      ctx.logger.error("Failed to retrieve users by loginIDs", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async getUsersByOrgID(
    ctx: IContext,
    {
      orgID,
      includeArchived = true,
      returnObject = false,
      useID = false,
      properties,
      sortField,
      sortDirection,
      offset,
      limit,
    }: GetUsersByOrgIDInput,
  ): Promise<IUserWithData[] | Record<string, IUserWithData>> {
    ctx.logger.verbose(`Getting users from DB by orgID: ${orgID}...`);
    const db = getDBClient(ctx);
    let users: IUserWithData[];
    try {
      const defaultIndexName = properties?.every(
        (property) => cacheInjectorIndexedAttributesMap[property],
      )
        ? "cache-injector-index"
        : "orgID-index";
      const options: IDBReadOptions = {
        indexName: (sortField && mapSortFieldToIndex[sortField]?.indexName) || defaultIndexName,
        key: {
          orgID,
        },
      };

      if (properties) {
        options.attributes = properties.map(
          (property) => cacheInjectorIndexedAttributesMap[property] ?? property,
        );
      }

      if (sortField && mapSortFieldToIndex[sortField] && sortDirection && limit) {
        const { offset: transformedOffset, sortDirection: transformedSortDirection } =
          UserUtilities.getPageParams(ctx, {
            offset,
            sortField,
            sortDirection,
          });

        options.sortDirection = transformedSortDirection;
        options.offset = transformedOffset;
        options.limit = limit;
      }
      if (!includeArchived) {
        options.filter = {
          archived: {
            "<>": true,
          },
        };
      }

      users = await db.read(USERS_TABLE, options);
      users.forEach((user) => {
        user.ID ??= user.key!;
      });

      if (returnObject) {
        const usersObj = {};
        const key = useID ? "key" : "loginID";
        users.forEach((user) => {
          const keyValue = user[key];
          if (keyValue) {
            usersObj[keyValue] = user;
          }
        });
        return usersObj;
      }

      return users;
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static filterUsersByRole(users: IUser[], roleCodes: RoleCode[], include = true) {
    return users.filter((user) => {
      return include
        ? roleCodes.some((role) => user.roles.includes(role))
        : roleCodes.every((role) => !user.roles.includes(role));
    });
  }

  static async countUsersByOrgID(
    ctx: IContext,
    { orgID, includeArchived, keys }: CountUsersByOrgIDInput,
  ): Promise<number> {
    ctx.logger.verbose(`Counting users in DB by orgID: ${orgID}...`);
    try {
      if (keys) {
        return keys.length;
      }
      const db = getDBClient(ctx);
      const options: IDBReadOptions = {
        indexName: "orgID-index",
        key: {
          orgID,
        },
        attributes: ["orgID"],
      };

      if (!includeArchived) {
        options.filter = {
          archived: {
            "<>": true,
          },
        };
      }

      const users: { orgID: string }[] = await db.read(USERS_TABLE, options);
      return users.length;
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static userToProfileRoles(userRoles: IUserRole[]) {
    return _.map(userRoles, (role: IUserRole) => {
      return profileRoleFromUserRole(role);
    });
  }

  static async disablePush(platformARN: string, userID: string, ctx: IContext) {
    if (!platformARN) {
      throw new Error("platformARN not specified.");
    }
    const user = await UserUtilities.getUserByID(userID, ctx);
    const { loginID } = ctx.user;
    ctx.logger.verbose("user from db.", user);

    try {
      const allRelatedUserOrgs = await UserUtilities.getAllUserOrgs(ctx, {
        loginID,
        onlyIDs: true,
      });
      ctx.logger.verbose(
        `Total count of users: ${allRelatedUserOrgs.length}, for loginID: ${loginID}`,
      );
      const promises = allRelatedUserOrgs.map(async (userOrg) => {
        try {
          const relatedUser = await UserUtilities.getUserByID(userOrg.userID, ctx);
          ctx.logger.verbose("User from the database:", JSON.stringify(relatedUser, null, 4));
          await UserUtilities.disablePushForUser(platformARN, relatedUser, ctx);
        } catch (error) {
          if (ApiResponse.isUnexpectedError(error)) {
            throw error;
          }
        }
      });

      // Make sure we try to execute all promises
      const results = await Promise.allSettled(promises);
      let numSuccess = 0;
      let numFailure = 0;
      for (const result of results) {
        if (result.status === "rejected") {
          numFailure++;
          if (ApiResponse.isUnexpectedError(result.reason)) {
            ctx.logger.error("An error occurred during disablePush()", { error: result.reason });
          }
        } else {
          numSuccess++;
        }
      }
      ctx.logger.verbose("Requested user devices tokens have been disabled.", {
        numSuccess,
        numFailure,
      });
    } catch (error) {
      ctx.logger.error("An error occurred during disablePush()", { error });
    }
  }

  static async disablePushForUser(platformARN: string, user: IUser, ctx: IContext): Promise<void> {
    let platform = "";
    let currentDeviceTokens: IDeviceToken | undefined;
    if (user?.pushDeviceTokens) {
      currentDeviceTokens = user.pushDeviceTokens;
    }
    let index = -1;
    if (currentDeviceTokens?.ios) {
      const iosIndex = _.indexOf(currentDeviceTokens.ios, platformARN);
      if (iosIndex > -1) {
        ctx.logger.verbose("platform arn exist for ios.", index);
        platform = "ios";
        index = iosIndex;
      }
    }

    if (currentDeviceTokens?.android) {
      const androidIndex = _.indexOf(currentDeviceTokens.android, platformARN);
      if (androidIndex > -1) {
        ctx.logger.verbose("platform arn exist for android.", index);
        platform = "android";
        index = androidIndex;
      }
    }

    if (index > -1) {
      const event: UserEventItem = {
        key: user.orgID,
        entityType: "user",
        eventType: "removeDeviceToken",
        timeStamp: Time.now(),
        data: {
          ID: user.ID,
          platformARN,
          eventType: "removeDeviceToken",
          platform,
        },
        loginID: user.loginID,
        orgID: user.orgID,
      };

      try {
        await getEventStore(ctx).writeEvent(event, ctx);
      } catch (err) {
        ctx.logger.warn(
          `Failed to update user profile. Push notifications are not disable for ARN ${platformARN}.`,
          err,
        );
        throw err;
      }
    } else {
      ctx.logger.verbose(`Platform ARN ${platformARN} does not exist for user ${user.loginID}.`);
    }
  }

  static async enablePush(deviceToken: string, platform: string, ctx: IContext): Promise<string> {
    if (!platform) {
      throw new Error("platform not specified.");
    }
    if (!deviceToken) {
      throw new Error("deviceToken not specified.");
    }

    //Get our SNS object now. It will be passed around.
    const sns = AWSUtils.createSNS(ctx, { maxRetries: 2 });

    try {
      const endpointARN = await UserUtilities.createPlatformEndpointSNS(ctx, {
        sns,
        deviceToken,
        platform,
      });

      const { loginID } = ctx.user;
      const allRelatedUserOrgs = await UserUtilities.getAllUserOrgs(ctx, {
        loginID,
        onlyIDs: true,
      });
      ctx.logger.verbose(
        `Total count of users: ${allRelatedUserOrgs.length}, for loginID: ${loginID}`,
      );

      const promises = allRelatedUserOrgs.map(async (userOrg) => {
        const relatedUser = await UserUtilities.getUserByID(userOrg.userID, ctx);
        ctx.logger.verbose("User from the database:", JSON.stringify(relatedUser, null, 4));
        try {
          return UserUtilities.createEndpoint(ctx, {
            platform,
            endpointARN,
            user: relatedUser,
          });
        } catch (error) {
          throw new CIDError(`Failed to create endpoint for user ${userOrg.userID}`, {
            details: { endpointARN },
            cause: error,
          });
        }
      });

      await Promise.all(promises);

      ctx.logger.verbose("Platform Endpoint created successfully.");
      return endpointARN;
    } catch (error) {
      ctx.logger.error("Failed to create platform endpoint.", { error });
      throw error;
    }
  }

  static async createPlatformEndpointSNS(
    ctx: IContext,
    { sns, deviceToken, platform }: CreatePlatformEndpointSNSInput,
  ): Promise<string> {
    let platformForEnv = platform.toLowerCase();
    if (ctx.env === "prod") {
      platformForEnv = platform.toLowerCase();
    } else if (ctx.env === "stage") {
      platformForEnv = `${platformForEnv}Stage`;
    } else {
      platformForEnv = `${platformForEnv}Dev`;
    }
    const platformAppARN = ctx.config?.platformARNs?.[platformForEnv];
    if (!platformAppARN) {
      const message = `Platform ARN not found for ${platformForEnv}.`;
      ctx.logger.error(message);

      throw new Error(message);
    }

    const params = {
      PlatformApplicationArn: platformAppARN,
      Token: deviceToken,
    };

    ctx.logger.verbose("Creating platform endpoint.", {
      platform,
      endpointARN: platformAppARN,
    });

    try {
      const result = await sns.createPlatformEndpoint(params).promise();

      ctx.logger.verbose("Platform endpoint created successfully.");

      if (!result.EndpointArn) {
        throw new Error("EndpointArn not found in the response.");
      }

      return result.EndpointArn;
    } catch (error) {
      //If the platform application doesn't exist in SNS, we'll get a 404 back. In that case, we can
      //log a decent message to help ops get things fixed.
      if (error?.["statusCode"] === 404) {
        ctx.logger.error(
          `SNS Platform Application ${params.PlatformApplicationArn} does not exist. Compare the ARN in the configuration file with those in SNS.`,
          { error },
        );
      }

      ctx.logger.error("Failed to create platform endpoint. Push notifications are not enabled.", {
        error: CIDError.exposeErrorProperties(error),
      });

      throw error;
    }
  }

  static async createEndpoint(
    ctx: IContext,
    { platform, endpointARN, user }: CreateEndpointInput,
  ): Promise<void> {
    ctx.logger.verbose(`Adding device token for user ${user.ID}`);
    if (user?.pushDeviceTokens) {
      const currentDeviceTokens: IDeviceToken = user.pushDeviceTokens;

      if (platform === "ios" && currentDeviceTokens?.ios?.includes(endpointARN)) {
        ctx.logger.verbose("IOS Device token already registered, not adding new endpoint arn.");
        return;
      } else if (platform === "android" && currentDeviceTokens?.android?.includes(endpointARN)) {
        ctx.logger.verbose("Android Device token already registered, not adding new endpoint arn.");
        return;
      }
    }

    const createEvent = (eventType: string): UserEventItem => ({
      key: user.orgID,
      entityType: "user",
      eventType,
      timeStamp: Time.now(),
      data: {
        ID: user.ID,
        platformARN: endpointARN,
        eventType,
        platform,
      },
      loginID: user.loginID,
      orgID: user.orgID,
    });

    const event = createEvent("addDeviceToken");
    try {
      await getEventStore(ctx).writeEvent(event, ctx);
      ctx.logger.verbose(`Published ${event.eventType} event for user ${user.ID}`);
    } catch (err) {
      ctx.logger.error(`Failed to publish ${event.eventType} event for user ${user.ID}`, {
        error: err,
      });
      throw err;
    }
  }

  static async getInsightsViewerCostCenters(orgID: string, costCenterIDs: string[], ctx: IContext) {
    if (!costCenterIDs || costCenterIDs.length === 0) {
      ctx.logger.warn("No costCenterIDs provided, will not create the user.");

      throw ApiResponse.invalidRequest(
        "When assigning a user 'insightsViewer' role, insightsViewerOf.costCenterIDs field must be provided in the request body with valid cost center IDs.",
      );
    }

    const costCenterList = await UserUtilities.getCostCentersByIDs(ctx, {
      orgID,
      costCenterIDs,
    });

    const viewingCostCenters: IEntityReference[] = [];

    costCenterList.forEach((costCenter) => {
      viewingCostCenters.push({ ID: costCenter.ID, name: costCenter.name });
    });

    return viewingCostCenters;
  }

  static async projectUserSnapshot(
    ctx: IContext,
    { snapshot, events, updateSnapshot = false }: ProjectUserSnapshotInput,
  ): Promise<{ user: IUser; timeStamp?: string }> {
    try {
      const projector: UserProjector = new UserProjector(ctx);
      const projection = (await projector.project(
        UserAdapter.transformUser(snapshot),
        events,
      )) as IUser;
      ctx.logger.verbose(`Snapshot projection for ${snapshot?.key}`, {
        snapshot,
        projection,
      });
      let latestEventTimeStamp = snapshot?.timeStamp;
      if (!_.isEmpty(events)) {
        latestEventTimeStamp = events.at(-1)?.timeStamp;
      }
      // strip out any duplicate pushDeviceTokens
      if (projection.pushDeviceTokens) {
        if (projection.pushDeviceTokens.android) {
          projection.pushDeviceTokens.android = _.uniq(projection.pushDeviceTokens.android);
        }
        if (projection.pushDeviceTokens.ios) {
          projection.pushDeviceTokens.ios = _.uniq(projection.pushDeviceTokens.ios);
        }
      }
      if (updateSnapshot) {
        await UserUtilities.updateUserSnapshot(ctx, projection);
      }
      return {
        user: projection,
        timeStamp: updateSnapshot || !snapshot ? latestEventTimeStamp : snapshot?.timeStamp,
      };
    } catch (err) {
      ctx.logger.error("Failed to project", snapshot?.key);
      throw err;
    }
  }

  public static async getEventsSince(
    orgID: string,
    timeStamp: string,
    ctx: IContext,
  ): Promise<IDBEventItem[]> {
    try {
      return await getEventStore(ctx).getEventsSince(orgID, timeStamp, ctx);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.message === "Missing key.") {
        return [];
      }
      throw err;
    }
  }

  public static async getAllEvents(key: string, ctx: IContext): Promise<IDBEventItem[] | null> {
    try {
      const db = getDBClient(ctx);
      return await db.get<IDBEventItem[]>(EVENT_STORE_TABLE, { key });
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.message === "Missing key.") {
        return null;
      }
      throw err;
    }
  }

  public static isCostCenterEvent(event: IDBEventItem): boolean {
    return event.entityType?.toLowerCase() == "costcenter";
  }

  public static async getUserProjection(
    ctx: IContext,
    { orgID, userID, updateSnapshot = false }: GetUserProjectionInput,
  ): Promise<{ timeStamp?: string; user?: IUser }> {
    ctx.logger.verbose(`getting snapshot for user ${userID} in org ${orgID}`);
    const snapshot = await UserUtilities.getUserSnapshot(userID, ctx);
    const snapshotClone = structuredClone(snapshot);
    let events: IDBEventItem[] = [];
    if (snapshot) {
      ctx.logger.verbose(
        `Snapshot retrieved successfully with timeStamp ${snapshot.timeStamp} for user ${userID} in org ${orgID}`,
        { snapshot },
      );
      const from: moment.Moment = UserUtilities.getLookBackDistance(
        snapshot,
        LOOK_BACK_WINDOW_SECONDS,
        "seconds",
      );
      events = await this.getUserEventsSince(ctx, {
        orgID: UserAdapter.transformUser(snapshotClone).orgID,
        userID,
        timeStamp: from.toISOString(),
      });
    } else if (orgID) {
      const timeStamp: string = moment.utc().subtract(1, "hour").toISOString();
      ctx.logger.verbose(
        `No snapshot available. Getting all the events for user ${userID} in orgID ${orgID} since ${timeStamp}`,
      );
      events = await this.getUserEventsSince(ctx, {
        orgID,
        userID,
        timeStamp,
      });

      // if the only events are costCenter-related and there is no snapshot this user doesn't exist
      const costCenterEvents =
        events?.filter((event) => UserUtilities.isCostCenterEvent(event)) ?? [];

      if (events.length == costCenterEvents.length) {
        events = []; // so discard those events
      }
    } else {
      ctx.logger.verbose("request for user probably not in this environment");
      // fallthrough
    }
    // events or old snapshot
    let oldSnapshot = false;
    const now = moment.utc();
    if (snapshot) {
      const snapshotAge = moment.utc(snapshot.timeStamp);
      oldSnapshot = now.diff(snapshotAge, "day") > 1;
    }
    if (events.length) {
      try {
        const { user, timeStamp } = await UserUtilities.projectUserSnapshot(ctx, {
          snapshot,
          events,
          updateSnapshot,
        });

        return { user, timeStamp };
      } catch (ex) {
        ctx.logger.error("failed to project user", { error: CIDError.exposeErrorProperties(ex) });
        throw ex;
      }
    } else {
      if (snapshot) {
        if (oldSnapshot) {
          // refresh the snapshot timestamp
          snapshot.timeStamp = now.toISOString();
          await UserUtilities.updateUserSnapshotTimestamp(ctx, snapshot, snapshot.timeStamp);
        } else {
          ctx.logger.verbose("No new events. Snapshot up to date");
        }
        return { user: snapshot?.data || snapshot, timeStamp: snapshot.timeStamp };
      } else {
        ctx.logger.warn(`user ${userID} not found`);

        return {};
      }
    }
  }

  public static async getAllUserProjections(
    orgID: string,
    usersSnapshots: IUserWithData[],
    ctx: IContext,
  ): Promise<IUser[]> {
    const startTime = Date.now();
    let timeStamp: string = moment.utc(startTime).subtract(10, "seconds").toISOString();
    ctx.logger.verbose(`Getting all events for org ${orgID} since ${timeStamp}...`);
    const allOrgEvents = await this.getUserEventsSince(ctx, {
      orgID,
      timeStamp,
    });

    const users: IUser[] = [];

    for (const snapshot of usersSnapshots) {
      const userID = UserAdapter.transformUser(snapshot)?.ID;
      let events: IDBEventItem[] = [];

      if (snapshot) {
        ctx.logger.verbose(
          `Filter all events for user ${userID} in org ${orgID} since ${timeStamp}...`,
        );
        events = UserProjector.filterEventsByUserID(ctx, allOrgEvents, userID);
      } else if (orgID) {
        timeStamp = moment.utc().subtract(1, "hour").toISOString();
        ctx.logger.verbose(
          `No snapshot available. Getting all the events for user ${userID} in orgID ${orgID} since ${timeStamp}`,
        );
        events = await this.getUserEventsSince(ctx, {
          orgID,
          userID,
          timeStamp,
        });

        // if the only events are costCenter-related and there is no snapshot this user doesn't exist
        const costCenterEvents =
          events?.filter((event) => UserUtilities.isCostCenterEvent(event)) ?? [];

        if (events.length === costCenterEvents.length) {
          events = []; // so discard those events
        }
      } else {
        ctx.logger.warn("Request for user probably not in this environment.");
        // fallthrough
      }

      if (events.length) {
        const { user } = await UserUtilities.projectUserSnapshot(ctx, {
          snapshot,
          events,
          updateSnapshot: true,
        });

        users.push(user);
      } else {
        if (snapshot) {
          ctx.logger.verbose("No new events. Snapshot is up-to-date.");
          ctx.logger.verbose(
            `getAllUserProjections - for user ${snapshot.key} in org ${snapshot.orgID}`,
            startTime,
          );
          users.push(UserAdapter.transformUser(snapshot));
        } else {
          ctx.logger.warn(`User ${userID} not found.`);
        }
      }
    }

    // prevent a call to users service by injector
    overrideService(orgID, "users", () => Promise.resolve(users));

    for (const user of users) {
      // inserting userFullName
      await UserUtilities.injectFullName(orgID, [user], ctx);
    }
    return users;
  }

  public static async updateUserSnapshotTimestamp(
    ctx: IContext,
    snapshot: IUserWithData,
    timeStamp: string,
  ): Promise<{ timeStamp: string; user: IUser }> {
    try {
      ctx.logger.verbose(
        `refresh Timestamp for user ${snapshot?.data?.ID || snapshot?.ID} in ${
          snapshot?.data?.orgID || snapshot?.orgID
        }`,
      );

      const record = UserAdapter.transformRecord(snapshot);
      const db = getDBClient(ctx);
      await db.write({
        tableName: USERS_TABLE,
        itemToPut: { ...record, timeStamp },
      });
      return { user: snapshot.data, timeStamp };
    } catch (err) {
      ctx.logger.error(
        `Unable to refresh user ${snapshot.data.ID} timestamp in the mapping table!`,
        {
          error: CIDError.exposeErrorProperties(err),
        },
      );
      throw err;
    }
  }

  public static async updateUserSnapshot(
    ctx: IContext,
    projection: IUser,
    oldTimeStamp?: string,
  ): Promise<IUser> {
    let record = {
      data: projection,
      timeStamp: new Date().toISOString(),
      key: projection.ID,
      orgID: projection.orgID,
      loginID: projection.loginID,
    } as IUserWithData;

    record = UserAdapter.transformRecord(record);
    ctx.logger.verbose("Saving user into users mapping table.");
    ctx.logger.verbose("Database record:", record);
    try {
      const writeItem: IWriteItem = {
        tableName: USERS_TABLE,
        itemToPut: record,
      };
      if (oldTimeStamp) {
        writeItem.conditions = { timeStamp: oldTimeStamp };
      }
      const db = getDBClient(ctx);
      await db.write(writeItem);
      return projection;
    } catch (err) {
      ctx.logger.error("Unable to save user into the mapping table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  // Get entity-specific records for this org (orgID == key) since a timestamp
  public static async getEventsByEntityPerOrgSince(
    ctx: IContext,
    { key, entityTypes, timeStamp }: GetEventsByEntityPerOrgSinceInput,
  ): Promise<IDBEventItem[]> {
    const db = getDBClient(ctx);

    const events: IDBEventItem[] = await Utils.retry(
      () =>
        db.read(EVENT_STORE_TABLE, {
          key: {
            key,
            timeStamp: {
              ">": timeStamp,
            },
          },
          filter: {
            entityType: {
              IN: entityTypes,
            },
          },
        }),
      isRetryableError,
      3,
    );

    return _.sortBy(events, "timeStamp");
  }

  public static async getUserEventsSince(
    ctx: IContext,
    { orgID, userID, timeStamp }: GetUserEventsSinceInput,
  ) {
    let events: IDBEventItem[] = [];
    try {
      events = await UserUtilities.getEventsByEntityPerOrgSince(ctx, {
        key: orgID,
        entityTypes: UserProjector.EntityTypes,
        timeStamp,
      });

      if (events && events.length > 0) {
        if (userID) {
          // Filter org events by userID
          // different entity types store userID in different fields
          ctx.logger.verbose(
            `Getting events for user ${userID} in org ${orgID} since ${timeStamp}...`,
          );
          events = UserProjector.filterEventsByUserID(ctx, events, userID);
        }
        events = _.sortBy(events, ["timeStamp"]);
      }
    } catch (e) {
      // We don't want to throw the Missing key error if no events found
      // and return events as an empty array
      // @ts-expect-error TS18046
      if (e.message.includes("Missing key.")) {
        ctx.logger.verbose("No events found.");
      } else {
        ctx.logger.error("Unexpected error.", { error: e });
        throw e;
      }
    }

    return events;
  }

  static getRulesByType(type: string, ctx: IContext): Promise<IPolicyRuleRecord[]> {
    const request = Utils.getLambdaServiceRequest("policies", 3, 0, "GET", "/v3.0/rules", ctx);
    request.queryParams = { type };
    return request.send();
  }

  public static async handleExternalEvent(
    ctx: IContext,
    { orgID, entityType, eventType, event }: HandleExternalEventInput,
  ): Promise<boolean> {
    try {
      switch (entityType) {
        case "rule":
          switch (event.data.type) {
            case "expenses.approval.setApprover.custom":
            case "expenses.approval.setApprover.default":
              return await UserUtilities.updateSetApproverRules(ctx, orgID, event);
          }
          break;
        case "field":
          switch (eventType) {
            case "delete":
              return await UserUtilities.updateExpenseHubConfiguredFields(event, orgID, ctx);
          }
      }
    } catch (ex) {
      ctx.logger.error("Error, when handling external event", {
        error: CIDError.exposeErrorProperties(ex),
      });
    }
    return false;
  }

  public static async updateSetApproverRules(
    ctx: IContext,
    orgID: string,
    event: IDBEventItem,
  ): Promise<boolean> {
    ctx.user.orgID = orgID;
    const approvalRules = [
      ...(await UserUtilities.getRulesByType("expenses.approval.setApprover.custom", ctx)),
      ...(await UserUtilities.getRulesByType("expenses.approval.setApprover.default", ctx)),
    ];
    const changedRuleIndex = approvalRules.findIndex((x) => x.ID === event.data.ID);
    if (changedRuleIndex >= 0) {
      approvalRules[changedRuleIndex] = _.merge(approvalRules[changedRuleIndex], event.data);
    }

    const ruleActions = approvalRules
      .filter((x) => !x.isDeleted) // use only active rules
      .map((rule) => rule.evaluation.actions) // take actions
      .flatMap((x) => x ?? []);

    const approverIDs: string[] = ruleActions
      .filter((x) => ["setApprover", "setApproverToSpecificUser"].includes(x.operator)) // only setApprover* actions
      .flatMap((x) => x.approvers || [x.approver || {}])
      .map((x) => x.ID); // take approver IDs

    const approversLookup = new Set(approverIDs);
    // Note: Working with snapshots might be inaccurate sometimes
    const usersByOrgID = (await UserUtilities.getUsersByOrgID(ctx, { orgID })) as IUserWithData[];
    const users = usersByOrgID.map((x) => UserAdapter.transformUser(x));
    const usersToAddEARole = users.filter(
      (user) => approversLookup.has(user.ID) && !user.roles.includes(RoleCode.EA),
    );

    const addEARoleTasks = usersToAddEARole.map(async (user) => {
      const userData: IUserEventData = {
        roles: [...user.roles, RoleCode.EA],
      };

      // create UPSERT record in DB
      // orgID and loginID are always required - even though they do not change
      userData.orgID = user.orgID;
      userData.loginID = user.loginID;
      userData.ID = user.ID;
      userData.changes = ["roles"];

      await UserUtilities.addUserEvent(ctx, {
        param: userData,
        eventType: "update",
      });
    });

    // Errors are logged in addUserEvent
    await Promise.allSettled(addEARoleTasks);

    return true;
  }

  public static async updateExpenseHubConfiguredFields(
    { data: { ID: fieldID } }: { data: { ID: string } },
    orgID: string,
    ctx: IContext,
  ): Promise<boolean> {
    const dbUsers = (await UserUtilities.getUsersByOrgID(ctx, { orgID })) as IUserWithData[];
    const users: IUser[] = UserAdapter.transformUsers(dbUsers).map((x) => x);
    const patchTasks = users.map((user) => {
      const updatedFields = user.expenseHubConfiguredFields?.filter((field) => field !== fieldID);
      if (_.isEqual(user.expenseHubConfiguredFields, updatedFields)) {
        return Promise.resolve();
      }

      return UserUtilities.addPatchEvent(ctx, {
        orgID,
        userID: user.ID,
        operations: [
          {
            op: "replace",
            path: "/expenseHubConfiguredFields",
            value: updatedFields,
          },
        ],
      });
    });

    // errors are logged in addPatchEvent
    await Promise.allSettled(patchTasks);

    return true;
  }

  public static isSupportUser(user?: IUser): boolean {
    return Boolean((user?.emailAddress || "").match(supportEmailRegex));
  }

  static getOrgID(request: Api.IRequest, ctx: IContext) {
    let { orgID } = ctx.user;
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      orgID = request.queryParams?.orgid ?? orgID;
    }
    return orgID;
  }

  static getLookBackDistance(
    snapshot: IUserWithData,
    lookBackWindow: number,
    durationType: DurationConstructor,
  ): moment.Moment {
    const lastSnapshotUpdate = moment(snapshot.timeStamp);
    let someMomentsAgo = moment.utc().subtract(lookBackWindow, durationType);

    // take the later timestamp - don't want to reproject events from before the snapshot
    if (lastSnapshotUpdate.isAfter(someMomentsAgo)) {
      someMomentsAgo = lastSnapshotUpdate;
    }
    return someMomentsAgo;
  }

  static async getLatestUsersOf(
    ctx: IContext,
    { orgID, userOfArray, userSnapshots, batchGetUsers = false }: GetLatestUsersOfInput,
  ): Promise<(string | IUserReference | Partial<IUser>)[] | null> {
    if (!userOfArray) {
      return null;
    }

    // Transform snapshots upfront
    const transformedUserSnapshots = userSnapshots
      ? UserAdapter.transformUsers(userSnapshots)
      : null;

    let batchedUsers: IUser[] = [];

    // trying to avoid calling all users when possible
    // sometimes there may be many users passed in and grabbing all is better than using bulk get
    // also, sometimes this function is looped over with many users and many unique inputs so getting
    // all users by org may still be better than individual bulk gets for each
    const isBatchGet = batchGetUsers && userOfArray?.length < 10;
    if (isBatchGet) {
      const dbUsers = (await UserUtilities.getBatchUsersByIDs(
        ctx,
        userOfArray.map((user) => user.ID),
      )) as IUserWithData[];
      batchedUsers = UserAdapter.transformUsers(dbUsers);
    } else {
      overrideService(orgID, "users", async () => {
        const dbUsers = (await UserUtilities.getUsersByOrgID(ctx, { orgID })) as IUserWithData[];
        return UserAdapter.transformUsers(dbUsers);
      });
    }

    const latestUsers: (string | IUserReference | Partial<IUser>)[] = [];
    for (const user of userOfArray) {
      /* The correct structure for delegate and travelArranger should look like this
			"delegateOf" || "travelArrangerOf" :[{
				ID: user.ID,
				firstName: user.firstName,
				lastName: user.lastName,
				avatarURI: user.avatarURI
			}]*/
      // Some of the delegates in our system look like this "delegateOf":["5c79df28a702b82ea30c628f"] which is old data that is why we need to have this check
      const userID = typeof user === "string" ? user : user.ID;
      let snapshot: IUserWithData | undefined;

      if (transformedUserSnapshots) {
        snapshot = _.find(transformedUserSnapshots, (u) => {
          return u.ID === userID;
        });
      }

      if (!snapshot && isBatchGet) {
        snapshot = _.find(batchedUsers, (u) => u.ID === userID);
      } else if (!snapshot) {
        snapshot = await extract(
          "users",
          ["firstName", "lastName", "avatarURI", "avatarBackgroundColor"],
          orgID,
          userID,
          ctx,
        );
      }

      if (snapshot) {
        latestUsers.push({
          ID: snapshot.ID,
          firstName: snapshot.firstName,
          lastName: snapshot.lastName,
          avatarURI: snapshot.avatarURI,
          avatarBackgroundColor: snapshot.avatarBackgroundColor,
        });
      } else {
        ctx.logger.warn(
          `Failed to get the snapshot for user ID ${userID}. Will not be able to update delegate|travelArranger info.`,
        );

        // If failed to get the latest snapshot keep the original User in the array
        latestUsers.push(user);
      }
    }
    return latestUsers;
  }

  public static async getUserCards(userID: string, ctx: IContext): Promise<ICard[]> {
    ctx.logger.verbose("Getting all the cards for user", { userID });

    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0/me/private", ctx);

    try {
      const response: ICard[] = await request.send();

      ctx.logger.verbose("Cards retrieved:", { response });

      return response;
    } catch (error) {
      ctx.logger.error("Failed to get cards", { error: CIDError.exposeErrorProperties(error) });

      throw error;
    }
  }

  public static async getCardsByUserIDs(
    userIDs: string[],
    ctx: IContext,
  ): Promise<IPaginatedResponse<ICard>> {
    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "POST", "/v3.0/search", ctx);
    request.queryParams = {
      limit: -1,
    };
    request.body = {
      userids: userIDs,
    };
    return request.send();
  }

  public static async getCardsMe(ctx: IContext): Promise<IPaginatedResponse<ICard>> {
    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0/me", ctx);
    return request.send();
  }

  private static titleCase(str?: unknown) {
    if (!str || typeof str !== "string") return "";
    return str
      .toLowerCase()
      .split(" ")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" ");
  }

  public static injectCardProps(card?: ICard) {
    if (!card) return null;

    const { type, last4, reissued } = card;
    let { statusCode } = card;
    const typeLabel = UserUtilities.titleCase(type);
    if (
      statusCode === CardStatus.Open &&
      reissued &&
      (reissued?.reasonCode === "lost" || reissued?.reasonCode === "stolen")
    ) {
      statusCode = CardStatus.Closed;
    }

    return {
      ...card,
      statusCode,
      displayLabel: `${typeLabel} (…${last4})`,
      typeLabel,
      statusLabel: CardStatusCodes[statusCode],
    };
  }

  public static getPrimaryCard(cards: ICard[]) {
    let primaryCard: Partial<ICard> | null = null;
    const defaultCard: Partial<ICard> = {
      statusCode: "Issued" as CardStatus,
      last4: "",
      limit: 0,
    };

    if (!cards || cards.length === 0) return defaultCard;
    const injectCardProps = (card: Partial<ICard> & { cardInfo?: Record<string, unknown> }) => {
      let hasReissued = false;
      if (card.reissued?.reasonCode) {
        const { Damaged, Expired, Lost } = CardReissuedReasonCode;
        const {
          reissued: { reasonCode },
        } = card;
        switch (reasonCode as CardReissuedReasonCode) {
          case Damaged:
          case Expired:
          case Lost:
            hasReissued = true;
            break;
          default:
            break;
        }
      }
      return {
        ...card,
        cardInfo: {
          ...card.cardInfo,
          hasReissued,
          reissuedReason: hasReissued ? _.capitalize(card.reissued?.reasonCode) : null,
        },
      };
    };
    _.forEach(cards, (card) => {
      if (card) {
        const { statusCode, reissued } = card;
        if (!statusCode) {
          console.error("Card does not have statusCode to find primary card", card);
          return;
        }
        if (statusCode === CardStatus.Open) {
          primaryCard = injectCardProps(card);
        } else if (
          ((statusCode === CardStatus.IssuedInactive && !reissued) ||
            (statusCode === CardStatus.Inactive && !reissued) ||
            statusCode === CardStatus.NoWithdrawals) &&
          !primaryCard
        )
          primaryCard = injectCardProps(card);
      }
    });
    if (!primaryCard) primaryCard = defaultCard;
    return primaryCard;
  }

  public static sortByCardStatus(users: IUser[], sort: "asc" | "desc") {
    const activeCardUsers = users.filter((user) => {
      return user["primaryCard"].statusCode === "Open";
    });

    const inActiveCardUsers = users.filter((user) => {
      return user["primaryCard"].statusCode !== "Open";
    });

    const activeCardUsersSort = _.orderBy(
      activeCardUsers,
      [
        (user) => {
          return user["primaryCard"].last4;
        },
      ],
      [sort],
    );

    const inActiveCardUsersSort = _.orderBy(
      inActiveCardUsers,
      [
        (user) => {
          return SortStatuses[user["primaryCard"].statusCode];
        },
      ],
      [sort],
    );

    return sort === "desc"
      ? [...activeCardUsersSort, ...inActiveCardUsersSort]
      : [...inActiveCardUsersSort, ...activeCardUsersSort];
  }

  public static async getCardItems(
    ctx: IContext,
    users: IUser[],
  ): Promise<(IUser & { primaryCard?: Partial<ICard> })[]> {
    const usersWithCard = users.filter((user) => !_.isEmpty(user.cards));
    const chunks = _.chunk(usersWithCard, 500);
    const requests = chunks.map(async (chunk): Promise<ICard[]> => {
      const userIds = chunk.map((user) => user.ID);
      try {
        const response = await UserUtilities.getCardsByUserIDs(userIds, ctx);
        return response?.items ?? [];
      } catch (err) {
        const msg = "Get card items error";
        ctx.logger.error(msg, { error: err });
        throw new CIDError(msg, { cause: err });
      }
    });

    // use of Promise.all() is intentional here for fast-fail.
    const response = await Promise.all(requests);
    const cards = response.flat();

    for (const user of users) {
      if (user.cards?.length) {
        const cardItems = cards.filter((card) => _.isEqual(card?.cardholderID, user.ID));
        user.cardItems = cardItems.map((card) => UserUtilities.injectCardProps(card));
      }
      user["primaryCard"] = UserUtilities.getPrimaryCard(user.cardItems as ICard[]);
    }

    return users;
  }

  public static async enrollFraudAlert(
    userProfile: IUser,
    card: ICard,
    ctx: IContext,
  ): Promise<void> {
    if (!card.comdataID) {
      throw new Error("Card does not have comdataID to enroll fraud alert");
    }

    const client = UserUtilities.getProxyClient(ctx, card.comdataID);

    try {
      await client.updateCardProfile(ctx, {
        referenceID: card.cardReferenceID,
        stakeholderID: null,
        profile: userProfile,
        cardFormat: card.cardFormat,
      });
      ctx.logger.verbose(`User ${userProfile.ID} enrolled in fraud alert successfully.`);
    } catch (error) {
      ctx.logger.error("error credit proxy for fraud enrollment", {
        cardReferenceID: card.cardReferenceID,
        userID: userProfile.ID,
        error: CIDError.exposeErrorProperties(error),
      });

      throw error;
    }
  }

  private static getProxyClient(
    ctx: IContext,
    customerID: IComdataCustomerID,
  ): IProcessorProxyClient {
    return ctx.params!.Processor.ProcessorProxyClientFactory.getInstance(customerID);
  }

  public static async addPatchEvent(
    ctx: IContext,
    { orgID, userID, operations }: AddPatchEventInput,
  ): Promise<ApiResponse> {
    try {
      const eventStore = getEventStore(ctx);
      const event = eventStore.createEvent("patch", orgID, { ID: userID, patch: operations });
      await eventStore.writeEvent(event, ctx);

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Unable to add user patch event!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  public static async addDeleteEvent(ctx: IContext, orgID: string, userID: string) {
    try {
      const eventStore = getEventStore(ctx);
      const event = eventStore.createEvent("delete", orgID, { ID: userID });
      return await eventStore.writeEvent(event, ctx);
    } catch (err) {
      ctx.logger.error("Unable to add user delete event!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async injectFullName(orgID: string, users: IUser[], ctx: IContext): Promise<IUser[]> {
    const getFullName = ({ firstName, lastName }: IUser) => `${firstName} ${lastName}`;

    const injections: IInjection[] = [
      {
        path: "",
        service: "users",
        IDName: "ID",
        injectName: "userFullName",
        injectValue: getFullName,
        reqProps: ["firstName", "lastName", "avatarURI"],
      },
    ];

    try {
      // TODO: remove cast after migrating off of lib/common
      await inject(users, injections, orgID, ctx);
    } catch (err) {
      ctx.logger.error("An error occured while injecting values.", {
        error: CIDError.exposeErrorProperties(err),
      });
    }

    return users;
  }

  static getUserPropertiesForSearch(users: (IUser & { userFullName?: string })[]) {
    return _.map(users, (user) => {
      return {
        ID: user.ID, // reconcile records in searchByUserProperties
        firstName: user.firstName,
        lastName: user.lastName,
        userFullName: user.userFullName,
      };
    });
  }

  static checkForMatch(userProperty: unknown, keyword: string): boolean {
    const isUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const isUserUID = /^[0-9a-f]{24}$/i;
    const normalizeSearchString = _.flow([_.deburr.bind(_), _.trim.bind(_), _.toLower.bind(_)]);
    const searchPrefix: string = normalizeSearchString(keyword);

    if (keyword.length >= 2) {
      if (userProperty && typeof userProperty == "object") {
        return _.some(Object.values(userProperty), (user) =>
          UserUtilities.checkForMatch(user, keyword),
        );
      }
      if (_.isArray(userProperty)) {
        return _.some(userProperty, (user) => UserUtilities.checkForMatch(user, keyword));
      }
      if (
        typeof userProperty === "string" &&
        !isUID.test(userProperty) &&
        !isUserUID.test(userProperty)
      ) {
        const normalizedUserProperty: string = normalizeSearchString(userProperty);
        return _.includes(normalizedUserProperty, searchPrefix);
      }
      return false;
    }

    return false;
  }

  static searchByUserProperties(seachKeyword: string, users: IUser[]) {
    let userPropertiesForSearch = UserUtilities.getUserPropertiesForSearch(users);
    userPropertiesForSearch = _.filter(userPropertiesForSearch, (user) =>
      UserUtilities.checkForMatch(user, seachKeyword),
    );

    return _.filter(users, (user) => _.some(userPropertiesForSearch, (el) => el.ID == user.ID));
  }

  static async getUsersReferences(
    ctx: IContext,
    { orgID, usersOf, property = "delegateOf" }: GetUsersReferencesInput,
  ): Promise<IUserReference[]> {
    if (usersOf.length > 0) {
      // Get all the users for the org
      const dbUsers = (await UserUtilities.getUsersByOrgID(ctx, { orgID })) as IUserWithData[];
      const users = UserAdapter.transformUsers(dbUsers);

      // Filter the users to the ones specified in delegateOf|travelArrangerOf and transform them into IUserReference.
      // @ts-expect-error TS2322
      const userReferences: IUserReference[] = _.filter(users, (u) =>
        _.includes(usersOf, u.ID),
      ).map((u) => {
        const user = u;
        return {
          ID: user.ID,
          firstName: user.firstName,
          lastName: user.lastName,
          avatarURI: null,
          avatarBackgroundColor: user.avatarBackgroundColor,
        };
      });

      if (userReferences.length < usersOf.length) {
        // There must have been an ID in delegateOf that wasn't a user ID in the org...
        const userIDs = _.map(userReferences, (d) => d.ID);
        const missingUserIDs = _.difference(usersOf, userIDs);

        throw new Error(
          `Cannot update ${property}, ${JSON.stringify(
            missingUserIDs,
          )} users do not exist in the org.`,
        );
      }

      return userReferences;
    }

    return [];
  }

  static getUserIDsFromFronteggData(fronteggUser: FronteggUser, ctx: IContext): string[] {
    const userIDs: string[] = [];
    try {
      const data = JSON.parse(fronteggUser.metadata) as Record<string, string>;
      userIDs.push(...Object.values(data));
    } catch (error) {
      ctx.logger.info(`Error parsing frontegg user metadata ${JSON.stringify(fronteggUser)}`, {
        error: CIDError.exposeErrorProperties(error),
      });
    }
    return userIDs;
  }

  static async getUsersByTmcExternalIds(
    ctx: IContext,
    { orgID, tmc, ids }: GetUsersByTmcExternalIdsInput,
  ) {
    const db = getDBClient(ctx);
    // TODO: update this request
    const prop = `integrationInfo.${tmc}.externalID`;

    return await db.read(USERS_TABLE, {
      indexName: "orgID-index",
      key: { orgID },
      filter: {
        [prop]: {
          IN: ids,
        },
      },
    });
  }

  static async getUsersFromFileInOrg(
    ctx: IContext,
    emails: string[],
    orgID: string,
  ): Promise<IUser[]> {
    try {
      ctx.logger.verbose(`Getting users from DB with email not in org: ${orgID}...`);
      const db = getDBClient(ctx);
      const result: IUser[] = [];

      await this.forEachBatch(
        emails,
        async (items: string[]) => {
          const users = await db.read<IUserWithData>(USERS_TABLE, {
            indexName: "orgID-index",
            key: { orgID },
            filter: {
              loginID: {
                IN: items,
              },
            },
          });
          result.push(...UserAdapter.transformUsers(users));
        },
        100,
      );

      ctx.logger.verbose(`Got ${result.length} emails in all orgs`);
      return result;
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async getUsersEmailNotInOrg(
    ctx: IContext,
    emails: string[],
    orgID: string,
  ): Promise<string[]> {
    try {
      ctx.logger.verbose(`Getting users from DB with email not in org: ${orgID}...`);
      const db = getDBClient(ctx);
      const usersEmails: IUser[] = [];

      await this.forEachBatch(
        emails,
        async (items: string[]) => {
          const users = await db.read<IUserWithData>(USERS_TABLE, {
            indexName: "orgID-index",
            filter: {
              orgID: {
                "<>": orgID,
              },
              loginID: {
                IN: items,
              },
            },
          });
          usersEmails.push(...UserAdapter.transformUsers(users));
        },
        100,
      );

      ctx.logger.verbose(`Got ${usersEmails.length} emails in all orgs`);
      return usersEmails?.map((item) => item?.emailAddress?.toLowerCase());
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  /**
   * correctly extract email address from format like 'User Name <user@example.com>'
   * @param email
   * @returns extracted email address if one is found, or the original string
   */
  public static extractEmail(email: string): string {
    // This extracts for the final sequence of <...> in the email, in order to avoid problematic
    // examples from misconfigured email clients e.g.: "User Name <some@email>" <actual@email.address>
    const [, candidate] = email.match(/.*<([^<]+?)>/) ?? [];

    return candidate && isValidEmail(candidate) ? candidate : email;
  }

  public static async handleEmailBounce(
    ctx: IContext,
    message: {
      bounce?: {
        bounceSubType: string;
        bounceType: string;
        bouncedRecipients: {
          emailAddress: string;
        }[];
      };
    },
  ): Promise<void> {
    const bounce = message.bounce?.bouncedRecipients?.[0];

    if (!bounce?.emailAddress) {
      ctx.logger.warn("Got malformed email bounce message", { message });

      return;
    }

    if (message.bounce?.bounceType === "Transient" && message.bounce?.bounceSubType === "General") {
      ctx.logger.warn(
        "Got transient general bounce message. This could possibly be an Out-of-Office auto-reply. Ignoring.",
        {
          message,
        },
      );

      return;
    }

    const email = UserUtilities.extractEmail(bounce.emailAddress);
    const users = await UserUtilities.getAllUsersByLoginID(ctx, email);

    for (const user of users) {
      const operations: Operation[] = [
        {
          op: user.emailStatus ? "replace" : "add",
          path: "/emailStatus",
          value: "undeliverable",
        },
        {
          op: user.undeliverableReason ? "replace" : "add",
          path: "/undeliverableReason",
          value: "bounce",
        },
      ];

      await UserUtilities.addPatchEvent(ctx, {
        orgID: user.orgID,
        userID: user.ID,
        operations,
      });
    }
  }

  static async forEachBatch<T>(
    array: T[],
    callback: (slice: T[]) => void | Promise<void>,
    length = 1000,
  ) {
    const count = Math.ceil(array.length / length);
    let handledCount = 0;
    while (handledCount < count) {
      const items = array.slice(handledCount * length, (handledCount + 1) * length);
      await callback(items);
      handledCount += 1;
    }
  }

  static async validateEmailAddress(ctx: IContext, email: string): Promise<string> {
    try {
      const request = Utils.getLambdaServiceRequest(
        "emails",
        3,
        0,
        "POST",
        "/v3.0/validateemailaddress/private",
        ctx,
      );
      request.body = { email };
      const result = await request.send();
      return result?.emailStatus;
    } catch (e) {
      ctx.logger.error("Error occurred while trying validate email address", {
        email,
        error: CIDError.exposeErrorProperties(e),
      });
      return "unknown";
    }
  }

  static validateName(ctx: IContext, name: string, isLast = false): void {
    const charLimit = isLast ? CHARACTER_LIMIT.lastName : CHARACTER_LIMIT.firstName;
    const nameType = isLast ? "Last" : "First";
    if (name.length > charLimit) {
      ctx.logger.error(`${nameType} name character limit exceeded ${charLimit}`);
      throw ApiResponse.invalidRequest(`${nameType} name character limit exceeded ${charLimit}`);
    }

    if (!validCharacters.test(name)) {
      ctx.logger.error(`${nameType} name contains a non-alphabetical character`);
      throw ApiResponse.invalidRequest(`${nameType} name contains a non-alphabetical character`);
    }
  }

  static validateRoles(ctx: IContext, roles: string[]): void {
    const { customizable, invalid } = roles.reduce<{ customizable: string[]; invalid: string[] }>(
      (acc, roleID) => {
        const isCustomizable = isUUID(roleID);

        if (
          // EUR-4175: you can't make a CR dude
          roleID.toUpperCase() === (RoleCode.CR as string) ||
          (!isSystemRole(roleID) && !isCustomizable)
        ) {
          acc.invalid.push(roleID);

          return acc;
        }

        if (isCustomizable) {
          acc.customizable.push(roleID);
        }

        return acc;
      },
      {
        customizable: [],
        invalid: [],
      },
    );

    if (invalid.length > 0) {
      ctx.logger.error("Illegal roles specified.", invalid);
      throw ApiResponse.invalidParameter("roles");
    }

    if (customizable.length > MAX_CUSTOMIZABLE_ROLES) {
      ctx.logger.error("Too many customizable roles specified.");

      throw ApiResponse.invalidParameter("roles");
    }
  }

  static getWelcomeEmailToUserBody(recipient: IUser) {
    return {
      user: _.pick(recipient, [
        "ID",
        "loginID",
        "firstName",
        "lastName",
        "emailAddress",
        "emailStatus",
        "orgID",
      ]),
    };
  }

  static async sendWelcomeEmailToUser(ctx: IContext, recipient: IUser) {
    if (await areNotificationsDisabled(ctx, recipient)) {
      return;
    }

    const body = UserUtilities.getWelcomeEmailToUserBody(recipient);
    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/welcomeemail/private",
      ctx,
    );
    request.queryParams = { orgid: recipient.orgID };
    request.checkOrg = true; // force receiver to use provided orgid
    request.body = body;
    ctx.logger.verbose(
      `calling /v3.0/welcomeemail/private to ${recipient.ID} in org ${recipient.orgID} as ${
        ctx.user.ID
      } in org ${ctx.user.orgID} having CR role ${ctx.user.hasRole(RoleCode.CR)} with`,
      request,
    );
    try {
      return await request.send();
    } catch (err) {
      ctx.logger.error(`Failed to send welcome email to user ${recipient.loginID}.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  public static generateDefaultApproverRule(spenderID: string, approverID: string, ruleID: string) {
    return {
      ID: ruleID,
      type: "expenses.approval.setApprover.default",
      evaluation: {
        actions: [
          {
            approver: { ID: approverID },
            operator: "setApproverToSpecificUser",
          },
        ],
        conditions: [
          {
            operator: "eq",
            property: "userID",
            value: spenderID,
          },
        ],
        if: "all",
      },
    };
  }

  public static async validateTravelArrangerOfInfo(
    ctx: IContext,
    travelArrangerOfInfo: ITravelArrangerOfInfo,
    _orgID: string,
  ): Promise<void> {
    if (_.isEmpty(travelArrangerOfInfo)) {
      return;
    }
    if (_.isNil(travelArrangerOfInfo.userType)) {
      throw ApiResponse.invalidRequest("Invalid travelArrangerOfInfo: 'userType' must be provided");
    }
    if (!Utils.getEnumByValue(ITravelArrangerUserTypes, travelArrangerOfInfo.userType)) {
      throw ApiResponse.invalidRequest(
        "Invalid travelArrangerOfInfo: 'userType' provided unknown type",
      );
    }
    if (
      travelArrangerOfInfo.scope &&
      !Utils.getEnumByValue(ITravelArrangerScope, travelArrangerOfInfo.scope)
    ) {
      throw ApiResponse.invalidRequest(
        "Invalid travelArrangerOfInfo: 'scope' provided unknown type",
      );
    }
    if (
      travelArrangerOfInfo.userType === ITravelArrangerUserTypes.SelectedUsers &&
      !travelArrangerOfInfo.users?.length
    ) {
      throw ApiResponse.invalidRequest(
        `Invalid travelArrangerOfInfo: 'users' must be provided for '${ITravelArrangerUserTypes.SelectedUsers}'.`,
      );
    }
    if (
      travelArrangerOfInfo.scope === ITravelArrangerScope.CostCenters &&
      !travelArrangerOfInfo.costCenters?.length
    ) {
      throw ApiResponse.invalidRequest(
        "Invalid travelArrangerOfInfo: 'costCenters' must be provided for 'costCenters' scope.",
      );
    }
    if (
      travelArrangerOfInfo.scope !== ITravelArrangerScope.CostCenters &&
      travelArrangerOfInfo.costCenters?.length
    ) {
      throw ApiResponse.invalidRequest(
        `Invalid travelArrangerOfInfo: 'scope' must be '${ITravelArrangerScope.CostCenters}', if 'costCenters' is provided.`,
      );
    }
    if (
      travelArrangerOfInfo.userType !== ITravelArrangerUserTypes.SelectedUsers &&
      travelArrangerOfInfo.users?.length
    ) {
      throw ApiResponse.invalidRequest(
        `Invalid travelArrangerOfInfo: 'users' must not be provided for no '${ITravelArrangerUserTypes.SelectedUsers}' userType.`,
      );
    }
    if (travelArrangerOfInfo.costCenters?.length) {
      const allCostCentersByOrgID = await CostCenters.get(ctx, {});
      const costCentersMap = _.keyBy(allCostCentersByOrgID, "ID");
      for (const costCenter of travelArrangerOfInfo.costCenters) {
        if (!costCentersMap[costCenter.ID]) {
          throw ApiResponse.invalidRequest(
            "Invalid travelArrangerOfInfo: 'costCenters' must contain existing cost centers.",
          );
        }
      }
    }
  }

  static getUserEventData(user: IUser, additionalValue: Record<string, unknown>): IUserEventData {
    const userEvent: IUserEventData = structuredClone(user);
    if ("spotnanaPersonaType" in additionalValue) {
      _.set(userEvent, "spotnanaPersonaType", additionalValue.spotnanaPersonaType);
    }
    if ("creatorID" in additionalValue) {
      _.set(userEvent, "creatorID", additionalValue.creatorID);
    }
    if ("office" in additionalValue) {
      _.set(userEvent, "office", additionalValue.office);
    }
    if (additionalValue?.tmcDefaultApproverId) {
      _.set(userEvent, "tmcDefaultApproverId", additionalValue.tmcDefaultApproverId);
    }
    return userEvent;
  }

  static async writeEventToUpdateDelegateOfForCreator(
    ctx: IContext,
    creatorID: string,
    user: IUser,
  ): Promise<void> {
    ctx.logger.verbose("Writing event to update delegateOf for creator...", creatorID);
    const creator = ctx.user;
    let delegateOf: IUserReference[] = [];
    const operations: Operation[] = [];
    if (Array.isArray(creator.delegateOf)) {
      delegateOf = [...creator.delegateOf];
    }
    if (delegateOf.some(({ ID }) => ID === user.ID)) {
      return;
    } else {
      delegateOf.push({ ID: user.ID, lastName: user.lastName, firstName: user.firstName });
    }

    if ("delegateOf" in creator) {
      operations.push({ op: "replace", path: "/delegateOf", value: delegateOf });
    } else {
      operations.push({ op: "add", path: "/delegateOf", value: delegateOf });
    }

    if (!creator.hasRole(RoleCode.expenseDelegate)) {
      operations.push({
        op: "replace",
        path: "/roles",
        value: [...creator.roles, RoleCode.expenseDelegate],
      });
    }

    await this.addPatchEvent(ctx, {
      orgID: creator.orgID,
      userID: creatorID,
      operations,
    });
  }

  /**
   * Extract all users that are a Travel Arranger or Travel Manager are responsible for.
   *
   * @param { IContext } ctx - context
   * @param { IUser } user - User to extract responsibility for
   * @param { string } orgID - orgID
   * @param onlyGuestsTravelers - for getUsers, get only GT related to restriction of the current TA
   * @param useCacheInjector
   * @param includeArchived
   * @returns { Array<IUser> } - list of users
   */
  static async extractUserIDsByTravelArranger(
    ctx: IContext,
    {
      user,
      orgID,
      useCacheInjector = false,
      onlyGuestsTravelers = false,
      includeArchived = true,
    }: ExtractUserIDsByTravelArrangerInput,
  ): Promise<IUser[]> {
    const isTravelManager = user.roles?.includes(RoleCode.TM);
    const { travelArrangerOfInfo } = user;

    // Return quickly if this is not a valid travel arranger/manager
    if (!isTravelManager && _.isEmpty(travelArrangerOfInfo)) {
      return [];
    }

    // We can return early if looking for only guests but this arranger is only for employees
    if (
      onlyGuestsTravelers &&
      travelArrangerOfInfo?.userType == ITravelArrangerUserTypes.Employees
    ) {
      return [];
    }

    let allOrgUsers: IUser[];

    if (useCacheInjector) {
      overrideService(orgID, "users", async () => {
        const users = (await UserUtilities.getUsersByOrgID(ctx, {
          orgID,
          includeArchived,
        })) as IUserWithData[];

        return UserAdapter.transformUsers(users)?.map((u) => u);
      });

      allOrgUsers =
        (await extract(
          "users",
          ["ID", "userFullName", "firstName", "lastName", "roles"],
          orgID,
          null,
          ctx,
        )) || [];
    } else {
      let users = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived,
      })) as IUserWithData[];

      users = UserAdapter.transformUsers(users);
      allOrgUsers = (await UserUtilities.getAllUserProjections(orgID, users, ctx)) || [];
    }
    const allOrgUsersMap = _.keyBy(allOrgUsers, "ID");

    // Prepare a user list and arranger's user type to know how we should filter the return
    let scopeUsers: IUser[] = [];
    let arrangerUserType: ITravelArrangerUserTypes;

    if (isTravelManager) {
      // travelManager role has access to all users for the org and should behave as an "all user types" arranger
      scopeUsers = allOrgUsers;
      arrangerUserType = ITravelArrangerUserTypes.All;
    } else {
      // This should be checked earlier, but typescript also needs it here to flag it not-undefined
      if (_.isEmpty(travelArrangerOfInfo)) {
        return [];
      }

      arrangerUserType = travelArrangerOfInfo.userType;
      switch (arrangerUserType) {
        case ITravelArrangerUserTypes.SelectedUsers:
          {
            // if it is a list of selected users, then we get them from the 'users' property
            scopeUsers =
              (travelArrangerOfInfo?.users
                ?.map(({ ID }) => allOrgUsersMap[ID])
                .filter(Boolean) as IUser[]) || [];
          }
          break;
        default: {
          switch (travelArrangerOfInfo.scope) {
            case ITravelArrangerScope.Company:
              // take all users from the org
              scopeUsers = allOrgUsers;
              break;
            case ITravelArrangerScope.CostCenters:
              {
                // get user from selected CCs
                if (_.isArray(travelArrangerOfInfo.costCenters)) {
                  const costCenterIDs = travelArrangerOfInfo.costCenters.map(({ ID }) => ID);
                  // receive CCs with their spenders
                  let costCentersWithSpenders: ICostCenter[];
                  if (useCacheInjector) {
                    overrideService(orgID, "costCenters", async () => {
                      return await CostCenters.get(ctx, {
                        costCenterIds: costCenterIDs,
                        includeSpenders: true,
                      });
                    });
                    costCentersWithSpenders = await extract(
                      "costCenters",
                      ["ID", "spenders"],
                      orgID,
                      null,
                      ctx,
                    );
                  } else {
                    costCentersWithSpenders = await CostCenters.get(ctx, {
                      costCenterIds: costCenterIDs,
                      includeSpenders: true,
                    });
                  }
                  // collect IDs of all spenders
                  const userIDsFromCCs = _.uniq(
                    costCentersWithSpenders.flatMap(({ spenders }) => spenders),
                  );
                  scopeUsers = userIDsFromCCs
                    .map((userID) => allOrgUsersMap[userID])
                    .filter(Boolean) as IUser[];
                } else {
                  throw new Error(
                    "Invalid travelArrangerOfInfo: 'costCenters' must be provided for 'costCenters' scope.",
                  );
                }
              }
              break;
            default: {
              throw new Error("Invalid travelArrangerOfInfo scope value.");
            }
          }
        }
      }
    }

    // Prioritize onlyGuestsTravelers because we don't want guests to show up in the ITravelArrangerUserTypes.Employees role
    if (onlyGuestsTravelers || arrangerUserType == ITravelArrangerUserTypes.GuestTravelers) {
      return scopeUsers.filter((u) => u?.roles?.includes(RoleCode.guestTraveler));
    }

    if (arrangerUserType == ITravelArrangerUserTypes.Employees) {
      return scopeUsers.filter((u) => !u?.roles?.includes(RoleCode.guestTraveler));
    }

    return scopeUsers;
  }

  /**
   * Determines if specified user has permissions as TA that allow to manage the user which they are trying to.
   * Returns true if the executor has TA role and target user is in this TA scope
   * @param {IUser} executor - user who is trying to make changes
   * @param {string} targetUserID - ID of the user they are trying to change
   * @param {IContext} ctx - context
   * @returns {boolean} - indicates whether executor has permissions or not
   */
  static async hasTravelArrangerPermissionToChangeGuestTraveler(
    executor: IUser,
    targetUserID: string,
    ctx: IContext,
  ): Promise<boolean> {
    if (!executor.hasRole(RoleCode.travelArranger)) {
      return false;
    }

    let userIDsOfTravelArrangerOf: IUserReference[] = [];
    if (!ctx.user.hasToggle("web.ui.travel.guestTraveler") && ctx.user.travelArrangerOf) {
      userIDsOfTravelArrangerOf = ctx.user.travelArrangerOf ?? [];
    } else if (ctx.user.travelArrangerOfInfo) {
      const users = await UserUtilities.extractUserIDsByTravelArranger(ctx, {
        user: ctx.user,
        orgID: ctx.user.orgID,
        useCacheInjector: false,
        onlyGuestsTravelers: true,
        includeArchived: true,
      });

      userIDsOfTravelArrangerOf = _.uniqBy([...userIDsOfTravelArrangerOf, ...users], "ID");
    }

    const user = userIDsOfTravelArrangerOf.find((u) => u.ID === targetUserID);
    return Boolean(user);
  }

  static async getUsersByLoginID(ctx: IContext, loginID: string) {
    const lowerCaseLoginID = loginID.toLowerCase();
    ctx.logger.verbose(`Getting users ${loginID} from DB...`);
    try {
      const db = getDBClient(ctx);
      const usersDB = await db.read<IUserWithData>(USERS_TABLE, {
        indexName: "loginID-index",
        key: { loginID: lowerCaseLoginID },
      });
      let users = UserAdapter.transformUsers(usersDB);
      if (users.length === 0) {
        throw ApiResponse.notFound();
      }

      users = _.filter(users, (user) => !user.archived);
      return users.sort((a, b) => a.loginID.localeCompare(b.loginID)).map((user) => user);
    } catch (err) {
      if ((err as IApiResponse).statusCode === 404) {
        throw err;
      }
      ctx.logger.error(`Failed to retrieve user with ID ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  static getIDType(ID: string): string {
    return isValidEmail(ID) ? "loginID" : "userID";
  }

  static async getOrganizationsData(
    ctx: IContext,
    params: { orgIDs: string[]; properties?: string[] },
  ): Promise<IOrganization[]> {
    const { orgIDs, properties } = params;
    try {
      const request = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "POST",
        "/v3.0/search/orgs/multientity/private",
        ctx,
      );
      request.body = { orgIDs, properties };

      return await request.send();
    } catch (error) {
      if (ApiResponse.isUnexpectedError(error)) {
        ctx.logger.error("Error retrieving organizations", {
          error: CIDError.exposeErrorProperties(error),
        });
      }
      throw ApiResponse.invalidRequest("Failed to retrieve organizations.");
    }
  }

  static async getAllUserOrgs(
    ctx: IContext,
    params: {
      loginID: string;
      onlyIDs?: boolean;
      users?: IUser[];
    },
  ): Promise<{ orgID: string; userID: string; orgName?: string; sandbox?: boolean }[]> {
    const { loginID, onlyIDs = false, users: usersList } = params;
    let users: IUser[] = usersList ?? [];

    if (!users.length) {
      try {
        users = await UserUtilities.getUsersByLoginID(ctx, loginID);
      } catch (err) {
        throw ApiResponse.fromError(err);
      }
    }

    // If no users found, then requested login is not taken yet
    // Organizations service returns 404 is passed empty list of orgIDs,
    // so it is better to return empty array right away
    if (!users.length) {
      ctx.logger.warn(`User with loginID: ${loginID} not found in any organization`);
      return [];
    }

    // Hide decommissioned orgs from this list
    users = users.filter((user) => !user.loginDecommissioned);

    if (onlyIDs) {
      return users.map((user) => ({ orgID: user.orgID, userID: user.ID }));
    }

    const orgIDs = users.map(({ orgID }) => orgID);
    const orgs = await UserUtilities.getOrganizationsData(ctx, {
      orgIDs,
      properties: ["name", "sandbox", "ID"],
    });
    const orgsMap: Record<string, IOrganization> = orgs.reduce((acc, org) => {
      acc[org.ID] = org;
      return acc;
    }, {});

    const data = users.map((user) => UserUtilities.formatUserOrg(user, orgsMap[user.orgID]));

    return data;
  }

  static formatUserOrg(user: IUser, org?: IOrganization) {
    return {
      orgID: user.orgID,
      userID: user.ID,
      orgName: org?.name,
      sandbox: org?.sandbox,
    };
  }

  /**
   * Determines if specified user has permissions as TM that allow to manage the user which they are trying to.
   * Returns true if the executor has TM role and he is trying to manage GT
   * @param {IUser} executor - user who is trying to make changes
   * @param {string} targetUserID - ID of the user they are trying to change
   * @param {IContext} ctx - context
   * @returns {boolean} - indicates whether executor has permissions or not
   */
  static async hasTravelManagerPermissionToChangeGuestTraveler(
    executor: IUser,
    targetUserID: string,
    ctx: IContext,
  ): Promise<boolean> {
    if (!executor.hasRole(RoleCode.TM)) {
      return false;
    }

    if (ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
      // if the GT toggle is enabled, TM has an access to the guests only
      const userProjection = await UserUtilities.getUserProjection(ctx, {
        orgID: executor.orgID,
        userID: targetUserID,
        updateSnapshot: true,
      });

      return (
        Boolean(userProjection?.user) &&
        [RoleCode.guestTraveler, RoleCode.traveler].some((travelRole) =>
          userProjection.user?.roles?.includes(travelRole),
        )
      );
    } else {
      // in order to not break previous behavior that suggests that TM has an access to all org users
      return true;
    }
  }

  /**
   * Determines if specified user has any travel permissions that allow to manage the user which they are trying to.
   * Returns true if either the executor has TM role and he is trying to manage GT
   * or the executor has TA role and target user is in this TA scope
   * @param {IUser} executor - user who is trying to make changes
   * @param {string} targetUserID - ID of the user they are trying to change
   * @param {IContext} ctx - context
   * @returns {boolean} - indicates whether executor has permissions or not
   */
  static async hasUserTravelPermissionToChangeGuestTraveler(
    executor: IUser,
    targetUserID: string,
    ctx: IContext,
  ): Promise<boolean> {
    return (
      (await UserUtilities.hasTravelManagerPermissionToChangeGuestTraveler(
        executor,
        targetUserID,
        ctx,
      )) ||
      (await UserUtilities.hasTravelArrangerPermissionToChangeGuestTraveler(
        executor,
        targetUserID,
        ctx,
      ))
    );
  }

  static async getUserByLoginIDWithLastOrgUsed(ctx: IContext, loginID: string) {
    let users = await UserUtilities.getAllUsersByLoginID(ctx, loginID);
    users = users.filter((u) => !u.archived && !u.loginDecommissioned && !u.loginRestricted);

    if (!users.length) {
      throw ApiResponse.notFound();
    }

    let [user] = users;
    if (!user) {
      throw ApiResponse.notFound();
    }

    // if cognito is enabled, we should prefer the last org the user was logged in
    const cognitoUser = await Cognito.getUser(loginID, ctx);
    if (!cognitoUser) {
      // User exists in the DB but not in Cognito
      // This means the user wasn't migrated from Auth0 yet
      const cognitoUserCreateRequest = {
        requestBody: {
          firstName: user.firstName,
          lastName: user.lastName,
          loginID: user.loginID,
          password: UserUtilities.generateStrongPassword(),
        },
      };

      await Cognito.createUser(cognitoUserCreateRequest, user.orgID, user.ID, ctx);

      return user;
    }

    const lastOrgId = cognitoUser.UserAttributes?.find(
      (attr) => attr.Name === "custom:orgid",
    )?.Value;
    if (lastOrgId) {
      user = users.find((u) => u.orgID === lastOrgId) ?? user;
    }

    return user;
  }

  public static addDefaults(user: Partial<IUser>): Partial<IUser> {
    const defaults: Partial<IUser> = {
      avatarBackgroundColor: "#5E9693",
    };

    for (const field in defaults) {
      if (_.isEmpty(user[field])) {
        user[field] = defaults[field];
      }
    }

    return user;
  }

  public static validatePhone(phone?: string): ValidatePhoneResult {
    const normalizedPhone = phone?.replace(/\D/g, "") ?? "";
    if (!normalizedPhone) {
      return {
        success: true,
        phone: null,
      };
    }

    if (normalizedPhone.length !== 10) {
      return {
        success: false,
        error: "Phone number must have 10 digits when specified.",
      };
    }

    return {
      success: true,
      phone: normalizedPhone,
    };
  }

  static async isCardReissuanceReminderActiveByDate(
    ctx: IContext,
    orgID: string,
    key: string,
  ): Promise<{ isActive: boolean; cardReissuanceManagement?: CardReissuanceManagement }> {
    try {
      const cardReissuanceTimeline = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
        },
        "configure-card-reissuance-timeline",
      );

      if (!cardReissuanceTimeline) {
        ctx.logger.error("Card reissuance timeline configuration is not found.");
        return { isActive: false };
      }
      const config = cardReissuanceTimeline[key];
      if (!config) {
        ctx.logger.error(`Card reissuance timeline configuration for ${key} is not found.`);
        return { isActive: false };
      }

      const db = getDBClient(ctx);
      const [cardReissuanceManagement] = await db.read<CardReissuanceManagement>(
        CARD_REISSUANCE_MANAGEMENT_TABLE,
        {
          key: { PK: `ORGID#${orgID}` },
        },
      );

      if (!cardReissuanceManagement) {
        ctx.logger.error("Card reissuance management is not found.");
        return { isActive: false };
      }

      const expirationDate = moment(cardReissuanceManagement.expirationDate, "YYYY-MM-DD");
      const currentDate = moment();

      if (config.execute?.daysBeforeExpiration) {
        const executeThreshold = expirationDate
          .clone()
          .subtract(config.execute.daysBeforeExpiration, "days");
        const isWithinExecuteRange = currentDate.isSameOrAfter(executeThreshold);
        if (!isWithinExecuteRange) {
          return { isActive: false };
        }
      }

      if (config.dismiss?.daysBeforeExpiration) {
        const dismissThreshold = expirationDate
          .clone()
          .subtract(config.dismiss.daysBeforeExpiration, "days");
        const isWithinDismissRange = currentDate.isBefore(dismissThreshold);
        if (!isWithinDismissRange) {
          return { isActive: false };
        }
      }

      return { isActive: true, cardReissuanceManagement };
    } catch (err) {
      ctx.logger.error("Error occurred while checking card reissuance reminder status", {
        error: CIDError.exposeErrorProperties(err),
      });
      return { isActive: false };
    }
  }

  static async isCardReissuanceRenewalStatusInActive(
    ctx: IContext,
    orgID: string,
  ): Promise<boolean> {
    try {
      const db = getDBClient(ctx);
      const [cardReissuanceManagement] = await db.read<CardReissuanceManagement>(
        CARD_REISSUANCE_MANAGEMENT_TABLE,
        {
          key: { PK: `ORGID#${orgID}` },
        },
      );

      return cardReissuanceManagement?.renewalStatus === RenewalStatus.prep;
    } catch (err) {
      ctx.logger.error("Error occurred while checking card reissuance renewal status", {
        error: CIDError.exposeErrorProperties(err),
      });
      return false;
    }
  }

  static getExpirationTimeline({
    timeline,
    type,
    expirationYYMM,
    cardVersion = "old",
    startDaysDefault,
    endDaysDefault,
    previousExpirationYYMM,
  }: {
    timeline: FeatureFlags["configure-card-reissuance-timeline"];
    type: TimelineTypes;
    cardVersion?: "old" | "reissued" | "both";
    endDaysDefault?: number;
    expirationYYMM?: string;
    previousExpirationYYMM?: string;
    startDaysDefault?: number;
  }) {
    const startDaysBefore = timeline?.[type]?.execute?.daysBeforeExpiration ?? startDaysDefault;
    const endDaysBefore = timeline?.[type]?.dismiss?.daysBeforeExpiration ?? endDaysDefault;

    // Cards with old expirationYYMM. Date references the one we had at
    // the moment when the reissuance process started.
    const endOfMonth = moment(expirationYYMM, "YYMM").utc().endOf("month");
    const startDate = endOfMonth.clone().subtract(startDaysBefore, "days");
    const endDate = endOfMonth.clone().subtract(endDaysBefore, "days");
    const now = moment();

    // Cards with updated expirationYYMM that has been set to
    // the original + 4y (all VC + PC that were used)
    const endOfMonthPrevExp = previousExpirationYYMM
      ? moment(previousExpirationYYMM, "YYMM").utc().endOf("month")
      : endOfMonth.clone().subtract(4, "years");
    const startDatePrevExp = endOfMonthPrevExp.clone().subtract(startDaysBefore, "days");
    const endDatePrevExp = endOfMonthPrevExp.clone().subtract(endDaysBefore, "days");

    let isWithinTimeframe = false;

    // Card's expiration changes when a physical card is used or when a virtual
    // card is reissued, so we cannot rely on the current expiration - 10 days
    // because it would be based on a future expiration date. Therefore, we need
    // to compare it against the old expiration date in such cases
    switch (cardVersion) {
      case "old":
        isWithinTimeframe = startDate.isSameOrBefore(now) && now.isBefore(endDate);
        break;
      case "reissued":
        isWithinTimeframe = startDatePrevExp.isSameOrBefore(now) && now.isBefore(endDatePrevExp);
        break;
      case "both":
        isWithinTimeframe =
          (startDate.isSameOrBefore(now) && now.isBefore(endDate)) ||
          (startDatePrevExp.isSameOrBefore(now) && now.isBefore(endDatePrevExp));
        break;
      default:
        isWithinTimeframe = false;
    }

    return {
      isWithinTimeframe,
      startDate,
      endDate,
    };
  }

  // since users service does not write snapshots directly to database
  // and instead writes events to eventStore
  // we have to check if snapshot matches constraits before creating an event
  public static async editAllowedByConstraints(
    ctx: IContext,
    data: { loginID?: string; user?: IUser; userID?: string },
  ): Promise<boolean> {
    const constraints = Constraints.getConstraintsData(ctx, USERS_TABLE, "write");
    const { userID, loginID } = data;
    let { user } = data;

    if (
      !constraints ||
      user?.ID === ctx.user.ID ||
      userID === ctx.user.ID ||
      loginID === ctx.user.loginID
    ) {
      return true;
    }

    if (!user) {
      if (userID) {
        user = await this.getUserByID(userID, ctx);
      } else if (loginID) {
        user = await this.getUserByLoginID(ctx, { loginID });
      }
    }

    if (!user) {
      return false;
    }

    user.defaultCostCenterID = user.defaultCostCenterID || user.defaultCostCenter?.ID;
    return Constraints.isItemActionPermitted(constraints, user);
  }

  public static isCostCenterInConstraints(ctx: IContext, defaultCostCenterID?: string): boolean {
    const constraints = Constraints.getConstraintsData(ctx, USERS_TABLE, "write");
    if (!constraints) {
      return true;
    }

    return Constraints.isItemActionPermitted(constraints, { defaultCostCenterID });
  }

  public static async getMigrationStatus(
    ctx: IContext,
    {
      orgID,
      user,
    }:
      | { user: Pick<IUser, "ID" | "orgID" | "emailAddress">; orgID?: never }
      | { orgID: string; user?: never },
  ) {
    const featureFlagsClient = ctx.params?.featureFlags;
    if (!featureFlagsClient) {
      throw new Error("Feature flags client is missing");
    }

    return await featureFlagsClient.getFlagValue(
      user
        ? {
            organization: { key: user.orgID },
            user: {
              key: user.ID,
              email: user.emailAddress,
            },
          }
        : {
            organization: { key: orgID },
          },
      "migration-cognito-to-frontegg",
    );
  }

  public static async decommissionUser({
    ctx,
    user,
    decommissionedFlag,
  }: {
    ctx: IContext;
    user: IUser;
    decommissionedFlag?: FeatureFlags["kill-switch-decommissioned-org"];
  }): Promise<void> {
    const isLoginDecommissioned =
      decommissionedFlag ??
      (await ctx.params!.featureFlags!.getFlagValue(
        {
          organization: { key: user.orgID },
          user: { key: user.ID, email: user.loginID },
        },
        "kill-switch-decommissioned-org",
      ));

    if (isLoginDecommissioned?.enabled) {
      if (!user.loginDecommissioned) {
        const event: IUserEventData = {
          orgID: user.orgID,
          ID: user.ID,
          loginID: user.loginID,
          loginDecommissioned: true,
          changes: ["loginDecommissioned"],
        };
        await UserUtilities.addUserEvent(ctx, {
          param: event,
          eventType: "update",
          skipEvent: false,
        });

        // Update the in-memory user in case downstream operations fire before the event is processed
        user.loginDecommissioned = true;
      }

      // disable push tokens/notifications
      if (user.pushDeviceTokens) {
        const promises: Promise<unknown>[] = [];
        for (const token of user.pushDeviceTokens.ios ?? []) {
          promises.push(UserUtilities.disablePushForUser(token, user, ctx));
        }
        for (const token of user.pushDeviceTokens.android ?? []) {
          promises.push(UserUtilities.disablePushForUser(token, user, ctx));
        }
        await Promise.allSettled(promises);
      }
    } else {
      // Return early if there is nothing to do (we don't need to re-sync the auth provider)
      if (!user.loginDecommissioned) {
        return;
      }

      // We don't expect normal orgs to be re-commissioned, but this is handy for reverting our test users.
      const event: IUserEventData = {
        orgID: user.orgID,
        ID: user.ID,
        loginID: user.loginID,
        loginDecommissioned: false,
        changes: ["loginDecommissioned"],
      };
      await UserUtilities.addUserEvent(ctx, {
        param: event,
        eventType: "update",
        skipEvent: false,
      });

      // Update the in-memory user in case downstream operations fire before the event is processed
      user.loginDecommissioned = true;
    }

    /*
       The following lines are commented out because this call would cause a sync before the
       user record has been updated in dynamoDB, so we would sync the wrong info. Look for
       syncUserOrganizations to be called in Snapshotter.handleEvent().

       // Sync the organization list to the auth provider
       const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(ctx, user);
       await authProviderUserManagement.syncUserOrganizations(user.emailAddress);
    */
  }
}
