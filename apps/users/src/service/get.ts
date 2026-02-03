import _ from "lodash";

import {
  CardBehavior,
  CardFormat,
  CardStatus,
  ExportCardLimitFrequency,
  ExportCardLockStatus,
  type ICard,
  type ScheduledCardLimitEvent,
} from "@core/cards-sdk";
import {
  CostCenters,
  Permissions as UserPermissions,
  UserType,
  type ICostCenter,
} from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  decodeEmailPathParam,
  FeatureTogglesV2,
  Permissions,
  RoleCode,
  UserAdapter,
  UserReimbursementPolicies,
  Utils,
  type Api,
  type IContext,
  type IUser,
  type IUserReference,
  type IUserWithData,
  type UserConstraintList,
} from "@core/common";
import { SortDirection } from "@core/dynamodb";

import { Cognito } from "./cognito";
import { ImportUsers } from "./importUsers";
import { Reminders } from "./reminders";
import { UserUtilities } from "./utils";

type IRequest = Api.IRequest;

const guestTravelerFeatureToggle = "web.ui.travel.guestTraveler";

type GetUserByIDInput = {
  consistentRead: boolean;
  orgID: string;
  request: IRequest;
};

export default class GetUsers {
  static async getUserMe(request: IRequest, ctx: IContext) {
    // remove user constraints for current call to always allow users to get their own records
    let originalReadConstraints: UserConstraintList | undefined;
    if (ctx.user.constraints?.users) {
      originalReadConstraints = Array.isArray(ctx.user.constraints?.users?.read)
        ? [...ctx.user.constraints.users.read]
        : ctx.user.constraints.users.read;
      ctx.user.constraints.users.read = "unconstrained";
    }

    const showCardItems = Utils.asBool(request.queryParams?.showcarditems ?? "false");
    try {
      const user: IUser = await UserUtilities.getUserByID(ctx.user.ID, ctx);

      // Make sure data contract does not change for mobile clients
      delete user.defaultApproverSchedule;

      if (showCardItems && user.cards.length) {
        const result = await UserUtilities.getCardsMe(ctx);
        const cards = result?.items ?? [];
        user.cardItems = cards.map((card) => UserUtilities.injectCardProps(card));
      }

      user.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: user.orgID,
        userOfArray: user.delegateOf,
        batchGetUsers: true,
      })) as IUserReference[];

      if (!ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
        user.travelArrangerOf = (await UserUtilities.getLatestUsersOf(ctx, {
          orgID: user.orgID,
          userOfArray: user.travelArrangerOf,
          batchGetUsers: true,
        })) as IUserReference[];
      } else if (user.travelArrangerOfInfo?.users) {
        user.travelArrangerOfInfo.users = (await UserUtilities.getLatestUsersOf(ctx, {
          orgID: user.orgID,
          userOfArray: user.travelArrangerOfInfo.users,
          batchGetUsers: true,
        })) as IUserReference[];
      }

      user.permissions = ctx.user.permissions ?? [];
      user.constraints = ctx.user.constraints ?? {};

      if (user.constraints.users?.read) {
        user.constraints.users.read = originalReadConstraints;
      }

      return ApiResponse.ok(UserUtilities.formatUserForReturn(user));
    } catch (err) {
      ctx.logger.error("Error in getUserMe!", { error: err });
      throw err;
    }
  }

  static async getReminders(request: IRequest, ctx: IContext) {
    const userID = request.queryParams?.userid ?? ctx.user.ID;
    ctx.logger.verbose("Getting reminders for user", userID);
    const legitCardStatuses = new Set([
      CardStatus.Open,
      CardStatus.IssuedInactive,
      CardStatus.Inactive,
      CardStatus.FraudBlocked,
    ]);

    try {
      const user = await UserUtilities.getUserByID(userID, ctx);

      const userCards = await UserUtilities.getCardsByUserIDs([user.ID], ctx);
      const userHasPhysicalCards = !!userCards?.items.find(
        ({ statusCode, cardFormat }) =>
          cardFormat === CardFormat.physical && legitCardStatuses.has(statusCode),
      );

      const firstVirtCard = userCards.items.find(
        ({ statusCode, cardFormat }) =>
          cardFormat === CardFormat.virtual && legitCardStatuses.has(statusCode),
      );

      const virtualExpirationYYMM = firstVirtCard?.expirationYYMM;
      const virtualPreviousExpirationYYMM = firstVirtCard?.previousExpirationYYMM;

      return await Reminders.getCardReissuanceReminders({
        ctx,
        user,
        userHasPhysicalCards,
        virtualExpirationYYMM,
        virtualPreviousExpirationYYMM,
      });
    } catch (err) {
      ctx.logger.error("Error in getReminders", { error: err });
      return ApiResponse.serverError(err);
    }
  }

  static validateGetRequest(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("Validating request..");

    if (!request?.pathParams?.userID) {
      ctx.logger.error("No userID posted!");
      throw ApiResponse.invalidRequest("No userID posted!");
    }
  }

  static async getUserByID(request: IRequest, ctx: IContext) {
    const orgID =
      ctx.user.hasRole(RoleCode.CR) && request.queryParams?.orgid
        ? request.queryParams.orgid
        : ctx.user.orgID;

    const includeDefaultApproverSchedule = Utils.asBool(
      request.queryParams?.includedefaultapproverschedule ?? "false",
    );

    const showCardItems = Utils.asBool(request.queryParams?.showcarditems ?? "false");

    // default to true because that's existing behavior
    const consistentRead: boolean = Utils.asBool(request.queryParams?.consistentread ?? "true");

    // remove user constraints for getting self
    if (ctx.user.ID === request.pathParams?.userID && ctx.user.constraints?.users) {
      ctx.user.constraints.users.read = "unconstrained";
    }

    try {
      GetUsers.validateGetRequest(request, ctx);
      const user = await GetUsers._getUserByID(ctx, {
        orgID,
        request,
        consistentRead,
      });

      if (!includeDefaultApproverSchedule) {
        // Make sure data contract does not change for mobile clients
        delete user.defaultApproverSchedule;
      }

      // Allow only to get certain users information for spender
      ctx.logger.verbose("Checking if caller is allowed to get the requested user...");

      if (
        ctx.user.hasRole(RoleCode.SP) &&
        (ctx.user.roles.length === 1 ||
          (ctx.user.roles.length === 2 && ctx.user.hasRole(RoleCode.traveler)))
      ) {
        let allowedUsersToGet: string[] = [];
        allowedUsersToGet.push(ctx.user.ID); // Myself
        if (ctx.user.defaultApprover?.ID) {
          allowedUsersToGet.push(ctx.user.defaultApprover.ID); // Default approver
        }
        if (ctx.user.delegateOf) {
          allowedUsersToGet = [...allowedUsersToGet, ...ctx.user.delegateOf.map((e) => e.ID)]; // Delegates
        }
        if (!user.ID || !allowedUsersToGet.includes(user.ID)) {
          throw ApiResponse.forbidden();
        }
      }

      const isCardRequestAllowed = AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM, RoleCode.travelArranger, RoleCode.TM],
        permissions: [Permissions.cards.read, Permissions.cards.edit],
      });

      if (showCardItems && user?.cards?.length && isCardRequestAllowed && user.ID) {
        const result = await UserUtilities.getCardsByUserIDs([user.ID], ctx);
        const cards = result?.items ?? [];
        user.cardItems = cards.map((card) => UserUtilities.injectCardProps(card));
      }

      if (!ctx.user.hasRole(RoleCode.CR) && ctx.user.orgID !== user.orgID) {
        ctx.logger.error("Caller is attempting to get a user from another org.");
        throw ApiResponse.forbidden();
      }
      return ApiResponse.ok(user);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.message === "Missing key.") {
        throw ApiResponse.notFound();
      }
      throw err;
    }
  }

  /**
   * quickest response
   * - NO delegates
   * - IGNORES recent events that are not projected
   */
  static async getUserForAuthorizer(request: IRequest, ctx: IContext) {
    try {
      const userID = request.pathParams?.userID;
      if (!userID) {
        throw ApiResponse.parameterRequired("userID");
      }

      ctx.logger.verbose(`authorizer called for ${userID}`, request);

      const projection = await UserUtilities.getUserSnapshot(userID, ctx);
      if (!projection) return ApiResponse.notFound();

      const user = UserAdapter.transformUser(projection);

      //Add the feature toggles for this user.
      user.toggles = await FeatureTogglesV2.getForUser(user, ctx);

      // Add the feature flags for user using new feature flag system
      user.featureFlags = await ctx.params?.featureFlags?.getAllFlags({
        organization: { key: user.orgID },
        user: { key: user.ID },
      });

      return ApiResponse.ok(UserUtilities.formatUserForReturn(user));
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.message === "Missing key.") {
        throw ApiResponse.notFound();
      }
      ctx.logger.warn("Unexpected error", { error: CIDError.exposeErrorProperties(err) });
      throw err;
    }
  }

  static async getUserSSOInfoByEmail_private(request: IRequest, ctx: IContext) {
    const loginID = decodeEmailPathParam(request.pathParams?.email);
    const orgID = request.queryParams?.orgid;
    const isMultiEntityEnabled = Utils.asBool(request.queryParams?.multientityenabled);
    if (!loginID) {
      throw ApiResponse.parameterRequired("email");
    }

    const user = await UserUtilities.getUserByLoginID(ctx, {
      loginID,
      withToggles: false,
      isMultiEntityEnabled,
      orgID,
    });

    if (!user) {
      return ApiResponse.notFound();
    }

    return ApiResponse.ok({
      ID: user.ID,
      orgID: user.orgID,
      firstName: user.firstName,
      lastName: user.lastName,
    });
  }

  static async userStatus(request: IRequest, ctx: IContext) {
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      throw ApiResponse.serverError("Feature flags not available");
    }

    const flags = await featureFlags.getAllFlags({
      organization: { key: ctx.user.orgID },
      user: { key: ctx.user.ID, email: ctx.user.emailAddress },
    });

    if (!flags["release-manage-user-enablement"]) {
      return ApiResponse.forbidden();
    }

    const loginID = decodeEmailPathParam(request.pathParams?.loginID);
    if (!loginID) {
      return ApiResponse.invalidRequest("Login ID missing");
    }

    if (!flags["release-frontegg-integration"]) {
      const user = await Cognito.getUser(loginID, ctx);

      return ApiResponse.ok({
        status: {
          enabled: user.Enabled,
        },
      });
    }

    const authProvider = ctx.params?.authProvider;
    if (!authProvider) {
      throw ApiResponse.serverError("Auth provider not available");
    }

    const user = await authProvider.getUserByEmail(loginID);
    if (!user) {
      return ApiResponse.notFound();
    }

    return ApiResponse.ok({
      status: {
        enabled: user.isEnabled,
      },
    });
  }

  /**
   * bypass org verification - do not expose to ApiGateway
   */
  static async getUserByID_private(request: IRequest, ctx: IContext) {
    ctx.logger.verbose("service bypassing cross-org checking and getting user by ID", ctx.user);

    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;

    // remove user constraints for private call
    if (ctx.user.constraints?.users) {
      ctx.user.constraints.users.read = "unconstrained";
    }

    // default to true because that's existing behavior
    const consistentRead = Utils.asBool(request.queryParams?.consistentread ?? "true");
    const getAccessData = Utils.asBool(request.queryParams?.getaccessdata ?? "false");

    try {
      GetUsers.validateGetRequest(request, ctx);
      const user = await GetUsers._getUserByID(ctx, {
        orgID,
        request,
        consistentRead,
      });

      if (getAccessData) {
        ctx.user = user;
        const { permissions, constraints } = await UserPermissions.getUsersAccessData(ctx);
        user.permissions = permissions;
        user.constraints = constraints;
      }

      return ApiResponse.ok(user);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.message === "Missing key.") {
        throw ApiResponse.notFound();
      }
      throw err;
    }
  }

  static async _getUserByID(ctx: IContext, { orgID, request, consistentRead }: GetUserByIDInput) {
    ctx.logger.verbose("Starting user projection - calling user: ", { user: ctx.user });
    const includeBusinessInfo = request.queryParams?.includebusinessinfo;
    try {
      const userID = request.pathParams?.userID;
      if (!userID) {
        throw ApiResponse.parameterRequired("userID");
      }

      let projection: IUser | undefined;
      if (consistentRead) {
        const response = await UserUtilities.getUserProjection(ctx, {
          orgID,
          userID,
          updateSnapshot: true,
        });

        projection = response.user;
      } else {
        projection = await UserUtilities.getUserSnapshot(userID, ctx);
      }

      if (!projection) {
        throw ApiResponse.notFound();
      }

      projection = UserAdapter.transformUser(projection);

      //Add the feature toggles for this user.
      projection.toggles = await FeatureTogglesV2.getForUser(projection, ctx);

      // Add the feature flags for user using new feature flag system
      projection.featureFlags = await ctx.params?.featureFlags?.getAllFlags({
        organization: { key: orgID },
        user: { key: userID, email: projection.loginID },
      });

      const decommissionedOrgFlag = projection.featureFlags?.["kill-switch-decommissioned-org"];
      if (decommissionedOrgFlag?.enabled !== undefined) {
        const isDecommissioned = Boolean(decommissionedOrgFlag?.enabled);
        if (isDecommissioned) {
          if (projection.loginDecommissioned !== isDecommissioned) {
            // If the user has not been marked as decommissioned, do it now.
            await UserUtilities.decommissionUser({
              ctx,
              user: projection,
              decommissionedFlag: decommissionedOrgFlag,
            });
          }
          projection.loginDecommissioned = isDecommissioned;
        } else if (projection.loginDecommissioned) {
          ctx.logger.warn("User loginDecommissioned is true but feature flag is disabled", {
            userID: projection.ID,
            orgID: projection.orgID,
          });
        }
      }

      projection.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: projection.orgID,
        userOfArray: projection.delegateOf,
        batchGetUsers: true,
      })) as IUserReference[];

      projection.travelArrangerOf = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: projection.orgID,
        userOfArray: projection.travelArrangerOf,
        batchGetUsers: true,
      })) as IUserReference[];

      if (projection.travelArrangerOfInfo?.users?.length) {
        projection.travelArrangerOfInfo.users = (await UserUtilities.getLatestUsersOf(ctx, {
          orgID: projection.orgID,
          userOfArray: projection.travelArrangerOfInfo.users,
          batchGetUsers: true,
        })) as IUserReference[];
      }

      if (includeBusinessInfo && projection.integrationInfo?.spotnana?.externalID) {
        try {
          const travelRequest = Utils.getLambdaServiceRequest(
            "travel",
            3,
            0,
            "GET",
            "/v3.0/tmc/users/{userID}",
            ctx,
          );
          travelRequest.pathParams = { userID: projection.integrationInfo.spotnana.externalID };
          const tmcBusinessInfo = await travelRequest.send();
          projection.office = tmcBusinessInfo?.officeRef?.id || null;
        } catch (e) {
          ctx.logger.error("Failed getting user business info:", { error: e });
        }
      }

      return UserUtilities.formatUserForReturn(projection);
    } catch (err) {
      ctx.logger.warn("Unexpected error", { error: err });
      throw err;
    }
  }

  static getTimeStampOfLastEvent(user) {
    return user.events.length === 0 ? user.createdDateTime : user.events.at(-1).timeStamp;
  }

  static getUsers(request: IRequest, ctx: IContext) {
    //If the user asked to get the user by loginID, then call that function instead.
    if (request.queryParams?.loginid) {
      return GetUsers.getUserByLoginID(request, /* private */ false, ctx);
    }

    return GetUsers.getUsersByOrg(request, ctx);
  }

  // simple list contains only IDs and names
  // it is used for cases when caller does not have "users.read" permissions
  // but have other permissions, which may require having access to users IDs and Names
  // such as Approval Rules Admin
  static async getSimpleUsersList(request: IRequest, ctx: IContext) {
    const applyConstraints = request.queryParams?.applyconstraints;

    if (applyConstraints && ctx.user.constraints?.[applyConstraints]) {
      ctx.user.constraints.users = ctx.user.constraints[applyConstraints];
    } else if (ctx.user.constraints?.users) {
      ctx.user.constraints.users.read = "unconstrained";
    }

    // grant temporary access to the caller
    if (ctx.user.permissions) {
      ctx.user.permissions.push(Permissions.users.read);
    }

    const response = await GetUsers.getUsersByOrg(request, ctx);
    response.body.items = response.body.items.map((user) => {
      const {
        ID,
        fullName,
        firstName,
        lastName,
        loginID,
        emailAddress,
        billingAddress,
        loginRestricted,
      } = user;
      return {
        ID,
        fullName,
        firstName,
        lastName,
        loginID,
        emailAddress,
        billingAddress,
        loginRestricted,
      };
    });

    return response;
  }

  static async getUsers_private(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    // Note, that if caller passes an empty string as either roles or properties,
    // we should treat it as if respective query parameter was not provided at all.
    const rolesString = request.queryParams?.roles || null;
    const roles = rolesString?.split(",") ?? [];

    const properties = request.queryParams?.properties
      ? request.queryParams?.properties?.split(",")
      : undefined;
    if (properties?.length && !properties.includes("ID")) {
      properties.push("ID");
    }

    //If the user asked to get the user by loginID, then call that function instead.
    if (request.queryParams?.loginid) {
      return GetUsers.getUserByLoginID(request, /* private */ true, ctx);
    }

    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    if (!orgID) {
      ctx.logger.warn("No orgID specified");
      return ApiResponse.ok([]);
    }

    const includeArchived = Utils.asBool(request.queryParams?.archived ?? "true");

    let users = (await UserUtilities.getUsersByOrgID(ctx, {
      orgID,
      includeArchived,
      properties,
    })) as IUserWithData[];

    users = UserAdapter.transformUsers(users);
    if (roles.length) {
      users = users.filter((user) => {
        return _.intersection(user?.roles ?? [], roles).length;
      });
    }

    const formattedUsers = (users || []).map((user) =>
      UserUtilities.formatUserForReturn(user, properties),
    );

    ctx.logger.verbose("Returning " + formattedUsers.length + " users for orgID=" + orgID);

    return ApiResponse.ok(formattedUsers);
  }

  static async getUserByLoginID(request: IRequest, isPrivate: boolean, ctx: IContext) {
    const loginID = request.queryParams?.loginid;
    if (!loginID) {
      throw ApiResponse.parameterRequired("loginID");
    }
    const orgID = UserUtilities.getOrgID(request, ctx);
    const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);

    const user = await UserUtilities.getUserByLoginID(ctx, {
      loginID,
      withToggles: true,
      orgID,
      isMultiEntityEnabled,
    });

    if (!isPrivate && user.orgID !== orgID) {
      ctx.logger.warn("Someone is trying to get user from other org using that user login ID");
      throw ApiResponse.notFound();
    }
    user.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
      orgID: user.orgID,
      userOfArray: user.delegateOf,
      batchGetUsers: true,
    })) as IUserReference[];

    if (!ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
      user.travelArrangerOf = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: user.orgID,
        userOfArray: user.travelArrangerOf,
        batchGetUsers: true,
      })) as IUserReference[];
    } else if (user.travelArrangerOfInfo?.users) {
      user.travelArrangerOfInfo.users = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: user.orgID,
        userOfArray: user.travelArrangerOfInfo.users,
        batchGetUsers: true,
      })) as IUserReference[];
    }

    const hasPermission =
      isPrivate ||
      user.ID === ctx.user.ID ||
      (ctx.user.hasRole(RoleCode.EA) &&
        user.defaultApprover &&
        user.defaultApprover.ID === ctx.user.ID) ||
      AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM],
        permissions: [Permissions.users.read, Permissions.users.edit],
      });
    if (!hasPermission) throw ApiResponse.forbidden();
    ctx.logger.verbose("Returning requested user..");

    return ApiResponse.ok(UserUtilities.formatUserForReturn(user));
  }

  static async getTravelers(request: IRequest, ctx: IContext) {
    const searchPrefix = request.queryParams?.prefix;
    const offset = request.queryParams?.offset;
    const { orgID, ID } = ctx.user;
    const userID = request.queryParams?.userid ?? ID;

    let users: IUser[] = [];
    const user = await UserUtilities.getUserByID(userID, ctx);

    if (!ctx.user.hasToggle(guestTravelerFeatureToggle)) {
      if (user.travelArrangerOf) {
        users = user?.travelArrangerOf as IUser[];
      }
    } else if (
      user.roles?.includes(RoleCode.travelArranger) &&
      !_.isEmpty(user.travelArrangerOfInfo)
    ) {
      const usersFromTravelArrangerOfInfo = await UserUtilities.extractUserIDsByTravelArranger(
        ctx,
        {
          user,
          orgID,
          useCacheInjector: true,
          onlyGuestsTravelers: false,
          includeArchived: false,
        },
      );
      if (usersFromTravelArrangerOfInfo?.length) {
        users = usersFromTravelArrangerOfInfo;
      }
    }

    // if user has TM role, need to response with all the employees and guests of his org
    if (user.roles?.includes(RoleCode.TM)) {
      const allOrgActiveUsers = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: false,
        sortField: "fullName",
      })) as IUserWithData[];

      if (!_.isEmpty(allOrgActiveUsers)) {
        users = allOrgActiveUsers;
      }
    }

    if (typeof searchPrefix === "string" && !!searchPrefix) {
      users = UserUtilities.searchByUserProperties(searchPrefix, users);
    }

    users = UserAdapter.transformUsers(users);

    users = users.map((u) => ({
      ...u,
      fullName: `${u.firstName} ${u.lastName}`,
    }));

    const defaultTraveler = {
      ...user,
      fullName: `${user.firstName} ${user.lastName}`,
    };
    users = users.filter((u) => u.ID !== user.ID);
    users.unshift(defaultTraveler);

    if (offset) {
      const url = new URL(request.requestURI!);
      url.searchParams.set("offset", offset);

      const response = ApiResponse.pagedCollection(url.toString(), users, 25, ctx);
      return response;
    }

    // @ts-expect-error TS2345
    const response = ApiResponse.pagedCollection(request.requestURI, users, 25, ctx);
    return response;
  }

  static async getUsersByOrg(request: IRequest, ctx: IContext) {
    const {
      ids: onlyIDs,
      offset,
      order: orderParam,
      prioritizerole: prioritizeRole,
      prefix: searchPrefix,
      roles: rolesString,
      sortby: sortingParam,
    } = request.queryParams ?? {};
    const onlyCount = Utils.asBool(request.queryParams?.count ?? "false");
    const includeArchived = Utils.asBool(request.queryParams?.archived ?? "true");
    const limit = Number(request.queryParams?.limit ?? 25);

    const omitProps = Utils.asBool(request.queryParams?.omitprops ?? "false");

    const internalSortingField = sortingParam ?? "fullName";
    const internalOrderField = orderParam === "descend" ? SortDirection.DESC : SortDirection.ASC;
    const showCardItems = Utils.asBool(request.queryParams?.showcarditems ?? "false");
    let userType = request.queryParams?.usertype as UserType | undefined;
    const roles = (rolesString ? rolesString.split(",") : []) as RoleCode[];

    let users: (IUser & { primaryCard?: Partial<ICard> })[] | null = null;
    let usersSnapshots: IUserWithData[] | undefined;
    const orgID = UserUtilities.getOrgID(request, ctx);
    const isSortByCards =
      showCardItems && _.includes(["cardStatus", "cardLimit"], internalSortingField);
    let canSearchBySpecificIndex = false;
    const realQuerySize = limit + 1;
    // we response with list of users in accordance to current user's role which is using for the request
    switch (prioritizeRole) {
      case RoleCode.travelArranger:
        {
          if (_.isEmpty(ctx.user?.travelArrangerOfInfo)) {
            return ApiResponse.ok([]);
          }

          // get users related to restriction of the current Travel Arranger
          users = await UserUtilities.extractUserIDsByTravelArranger(ctx, {
            user: ctx.user,
            orgID,
            useCacheInjector: false,
            onlyGuestsTravelers: true,
            includeArchived,
          });
        }
        break;
      default:
        {
          // if an user comes here with travelManager role, then we should response with all the guest from his org
          if (prioritizeRole === RoleCode.TM) {
            userType = UserType.guest;
          }

          const keys = await UserUtilities.getScopedUserKeys(ctx);

          if (onlyCount) {
            const count = await UserUtilities.countUsersByOrgID(ctx, {
              orgID,
              includeArchived,
              keys,
            });
            return ApiResponse.ok({ count });
          }

          if (keys) {
            usersSnapshots = await UserUtilities.getBatchUsersByIDs(ctx, keys);
          } else {
            canSearchBySpecificIndex =
              roles.length === 0 && !userType && !searchPrefix && !isSortByCards;
            usersSnapshots = (await UserUtilities.getUsersByOrgID(ctx, {
              orgID,
              includeArchived,
              returnObject: false,
              useID: false,
              sortField: canSearchBySpecificIndex ? internalSortingField : undefined,
              sortDirection: canSearchBySpecificIndex ? internalOrderField : undefined,
              offset: canSearchBySpecificIndex ? offset : undefined,
              limit: canSearchBySpecificIndex ? realQuerySize : undefined,
            })) as IUserWithData[]; //retrieve user snapshots
          }

          usersSnapshots = UserAdapter.transformUsers(usersSnapshots);

          if (roles.length) {
            usersSnapshots = UserUtilities.filterUsersByRole(usersSnapshots, roles, true);
          }

          if (userType && usersSnapshots) {
            usersSnapshots = UserUtilities.filterUsersByRole(
              usersSnapshots,
              [RoleCode.guestTraveler],
              userType === UserType.guest,
            );
          }

          if (_.isEmpty(usersSnapshots) && userType === UserType.guest) {
            // @ts-expect-error TS2345
            return ApiResponse.pagedCollection(request.requestURI, [], limit, ctx);
          }

          if (_.isEmpty(usersSnapshots)) {
            return ApiResponse.notFound(`usersSnapshots not found in org ${orgID}`);
          }

          ctx.logger.verbose(
            `Projecting all user snapshots received for org ${orgID}:`,
            usersSnapshots.length,
          );
          users = await UserUtilities.getAllUserProjections(orgID, usersSnapshots, ctx);
        }
        break;
    }
    if (typeof searchPrefix === "string") {
      // TODO: use feature flag for queries when Users are indexed in Elastic
      users = UserUtilities.searchByUserProperties(searchPrefix, users);
      ctx.logger.verbose(
        `Found ${users.length} users with properties matching search for "${searchPrefix}" in org ${orgID}.`,
      );
    }

    if (!onlyIDs) {
      if (isSortByCards) {
        users = await UserUtilities.getCardItems(ctx, users);

        switch (internalSortingField) {
          case "cardStatus":
            users = UserUtilities.sortByCardStatus(users, internalOrderField);
            break;
          case "cardLimit":
            users = users = _.orderBy(
              users,
              [
                (item) => {
                  return item?.primaryCard?.limit ?? 0;
                },
              ],
              [internalOrderField],
            );
            break;
        }
      }

      users = users.map((user) =>
        // @ts-expect-error TS2345
        UserUtilities.formatUserForReturn(user, [], omitProps ? ["costCenters"] : null),
      );

      for (const user of users) {
        user.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
          orgID: user.orgID,
          userOfArray: user.delegateOf,
          userSnapshots: usersSnapshots,
        })) as IUserReference[];
        if (!ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
          user.travelArrangerOf = (await UserUtilities.getLatestUsersOf(ctx, {
            orgID: user.orgID,
            userOfArray: user.travelArrangerOf,
            userSnapshots: usersSnapshots,
          })) as IUserReference[];
        } else if (user.travelArrangerOfInfo?.users) {
          user.travelArrangerOfInfo.users = (await UserUtilities.getLatestUsersOf(ctx, {
            orgID: user.orgID,
            userOfArray: user.travelArrangerOfInfo.users,
            userSnapshots: usersSnapshots,
          })) as IUserReference[];
        }
      }
    }

    if (onlyIDs) {
      return ApiResponse.ok(users.map((user) => user.ID));
    }
    let response: ApiResponse;
    if (canSearchBySpecificIndex) {
      const totalCount: number = await UserUtilities.countUsersByOrgID(ctx, {
        orgID,
        includeArchived,
      });
      const { items: userList, pagination } = UserUtilities.getPaginationDataFromDynamoDB(ctx, {
        data: users,
        sortField: internalSortingField,
        offsetQueryParam: offset,
        realQuerySize,
      });
      response = ApiResponse.formatPagedCollection(
        // @ts-expect-error TS2345
        request.requestURI,
        false,
        userList,
        pagination.offset,
        limit,
        totalCount,
        pagination.previousOffset,
      );
    } else {
      // @ts-expect-error TS2345
      response = ApiResponse.pagedCollection(request.requestURI, users, limit, ctx);
    }

    if (showCardItems && !["cardStatus", "cardLimit"].includes(internalSortingField)) {
      response.body.items = await UserUtilities.getCardItems(ctx, response.body.items);
    }

    return response;
  }

  static async getUsersFileURI(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const contentType = request.queryParams?.contenttype;
    const fileName = request.queryParams?.filename;
    if (!contentType) throw ApiResponse.parameterRequired("contenttype");
    if (!fileName) throw ApiResponse.parameterRequired("filename");
    const result = await ImportUsers.getUsersFileURI(ctx, fileName, contentType);
    ctx.logger.verbose("Users file URI and FileName for S3: ", result);
    return ApiResponse.ok(result);
  }

  static async verifyUserFile(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const fileName = request.pathParams?.filename;
      const externalBucket = request.queryParams?.bucket;
      const requestedByUser = request.queryParams?.requestedByUser;
      if (!fileName) throw ApiResponse.parameterRequired("filename");
      ctx.logger.verbose("Users: Start Users verify", fileName);
      const { hasError, downloadURI } = await ImportUsers.updateUsersFileData(ctx, {
        fileName,
        externalBucket,
        requestedByUser,
      });

      // if file have some errors, cloud return link for download file with error and status 400
      if (hasError) {
        const invalidRequestData = {
          errorMessage: {
            message:
              "Invalid request. The file contains invalid data. Please correct the data and try again.",
            downloadURI,
          },
        };
        ctx.logger.error("Validation: Incorrect file data: Return downloadURI for error file", {
          error: invalidRequestData,
        });
        throw ApiResponse.invalidRequest(invalidRequestData, true);
      }
      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Error while verifying Users File", err);
      // If the file contains an invalid value in a column
      // @ts-expect-error TS2339
      if (err?.code?.startsWith("CSV") && err?.lines) {
        throw ApiResponse.invalidRequest(err, true);
      }
      // @ts-expect-error TS2339
      if (err?.statusCode) {
        throw err;
      }
      // @ts-expect-error TS2345
      throw ApiResponse.invalidRequest(err, true);
    }
  }

  static async exportUsers(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const includeArchived = Utils.asBool(request.queryParams?.archived ?? "false");
    const externalBucket = request?.queryParams?.externalBucket || null;

    let users: IUser[] | null = null;
    const orgID = UserUtilities.getOrgID(request, ctx);
    const resultArray: string[] = [];
    let cardIDs: string[] = [];
    const cardsData = new Map();
    const hasCardsAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.cards.read, Permissions.cards.edit],
    });

    // getting users info
    let usersSnapshots = (await UserUtilities.getUsersByOrgID(ctx, {
      orgID,
      includeArchived,
    })) as IUserWithData[]; //retrieve user snapshots
    usersSnapshots = UserAdapter.transformUsers(usersSnapshots);

    const allCostCentersByOrgID = (await CostCenters.get(ctx, {})) || [];

    const allCostCentersMap = allCostCentersByOrgID.reduce<Record<string, ICostCenter>>(
      (acc, cc) => ((acc[cc.ID] = cc), acc),
      {},
    );

    if (_.isEmpty(usersSnapshots)) {
      return ApiResponse.notFound(`usersSnapshots not found in org ${orgID}`);
    }
    ctx.logger.verbose(
      `Projecting all user snapshots received for org ${orgID}:`,
      usersSnapshots.length,
    );
    users = await UserUtilities.getAllUserProjections(orgID, usersSnapshots, ctx);

    const sortingParam = request.queryParams?.sortby ?? "";
    const orderParam = request.queryParams?.order ?? "";

    const internalSortingField = sortingParam === "lastname" ? "lastName" : "firstName";
    const internalOrderField = orderParam === "descending" ? SortDirection.DESC : SortDirection.ASC;

    users = _.orderBy(
      users,
      [
        (item) => {
          const field = item[internalSortingField];
          return field ? field.toLowerCase() : "";
        },
      ],
      [internalOrderField],
    );

    // getting counts for multiplied columns and getting all card IDs
    const countsForMultiColumns = {
      delegateTo: 1,
      insightsCostCenter: 1,
      costCenters: 1,
    };
    users.forEach((user) => {
      const ccCount = user.costCenters?.length ?? 0;
      if (ccCount > countsForMultiColumns.costCenters) {
        countsForMultiColumns.costCenters = ccCount;
      }
      const insightsCCCount = (user.insightsViewerOf as any)?.costCenters?.length;
      if (insightsCCCount > countsForMultiColumns.insightsCostCenter) {
        countsForMultiColumns.insightsCostCenter = insightsCCCount;
      }
      const delegateOfCount = user.delegateOf?.length ?? 0;
      if (delegateOfCount > countsForMultiColumns.delegateTo) {
        countsForMultiColumns.delegateTo = delegateOfCount;
      }
      cardIDs = [...cardIDs, ...(user.cards as string[])];
    });
    ctx.logger.verbose(`Found ${cardIDs.length} cards`);
    // getting info about found cards
    if (cardIDs.length && hasCardsAccess) {
      if (ctx.user.loginID === "jobs-service@centerid.com") {
        ctx.user.roles = [RoleCode.FM];
      }
      await UserUtilities.forEachBatch(
        cardIDs,
        async (items) => {
          const cardsRequest = Utils.getLambdaServiceRequest(
            "cards",
            3,
            0,
            "POST",
            "/v3.0/search",
            ctx,
          );

          cardsRequest.queryParams = { limit: 250 };
          cardsRequest.body = { cardids: items };
          const cardsResponse = await cardsRequest.send();
          ctx.logger.verbose("Received card info", cardsResponse?.items);
          cardsResponse?.items?.forEach((cardItem) => {
            cardsData.set(cardItem.ID, cardItem);
          });
        },
        250,
      );
    }
    ctx.logger.verbose(`Received info for ${cardsData.size} cards`);

    // defining columns
    const multipleColumns = new Set(["delegateTo", "insightsCostCenter", "costCenters"]);
    const columns = [
      "firstName",
      "lastName",
      "emailAddress",
      "employeeID",
      "phone",
      "FM",
      "delegateTo",
      "orderCard",
      "cardLimit",
      "defaultApprover",
      "address1",
      "address2",
      "city",
      "state",
      "zipCode",
      "country",
      "insightsCostCenter",
      "defaultCostCenter",
      "costCenters",
      "welcomeEmail",
    ];

    const allowBulkAdminLock = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-bulk-admin-lock-and-one-time-card-enhancements",
    );

    const allowScheduledCardLimits = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-scheduled-card-limits",
    );

    const allowAdvancedMccControls = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-advanced-card-controls-and-templates",
    );

    if (allowScheduledCardLimits) {
      Utils.insertColumnToArr(columns, "limitFrequency", "cardLimit");
    }

    if (allowAdvancedMccControls) {
      const referenceColumn = columns.includes("limitFrequency") ? "limitFrequency" : "cardLimit";
      const referenceIndex = columns.indexOf(referenceColumn);

      Utils.insertColumnToArr(columns, "templateName", columns[referenceIndex + 1]!);
    }

    if (allowBulkAdminLock) {
      Utils.insertColumnToArr(columns, "cardLock", "cardLimit");
    }

    const isTravelToggleEnabled = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "web.ui.traveler",
      ctx,
    );
    if (isTravelToggleEnabled) {
      columns.push("Traveler", "travelManager");
    }
    const isMultiEntityToggleEnabled = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "multiEntity",
      ctx,
    );
    if (isMultiEntityToggleEnabled) {
      columns.push("ID");
    }
    const isReimbursementsUserPolicyEnabled = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "web.ui.reimbursements.userpolicy",
      ctx,
    );
    if (isReimbursementsUserPolicyEnabled) {
      columns.push("reimbursementPolicy");
    }

    // setting file headers
    resultArray[0] = columns
      .map((header) => {
        if (multipleColumns.has(header)) {
          const repeat = Array.from({ length: countsForMultiColumns[header] });
          repeat.fill(header);
          return repeat.join(",");
        }

        return header;
      })
      .toString();

    // filling users data by columns
    for (const user of users) {
      user.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
        orgID: user.orgID,
        userOfArray: user.delegateOf,
        userSnapshots: usersSnapshots,
      })) as IUserReference[];

      const rowArray: (string | number | undefined)[] = [];

      columns.forEach((head) => {
        switch (head) {
          case "FM": {
            rowArray.push(user.roles.includes(RoleCode.FM) ? "yes" : "no");
            break;
          }
          case "Traveler": {
            rowArray.push(user.roles.includes(RoleCode.traveler) ? "Yes" : "No");
            break;
          }
          case "travelManager": {
            rowArray.push(user.roles.includes(RoleCode.TM) ? "Yes" : "No");
            break;
          }
          case "delegateTo": {
            // multiple
            const data =
              user.delegateOf?.map((delegate) => {
                const delegateData = users?.find(({ ID }) => ID === delegate.ID);
                return delegateData?.emailAddress;
              }) || [];
            data.length = countsForMultiColumns.delegateTo;
            rowArray.push(data.toString());
            break;
          }
          case "orderCard": {
            rowArray.push("no");
            break;
          }
          case "limitFrequency": {
            if (!user.cards?.length) {
              rowArray.push(ExportCardLimitFrequency.Blank);
              break;
            }

            const activeCard = GetUsers.getActiveCard(user, cardsData, ctx);

            if (!activeCard) {
              rowArray.push(ExportCardLimitFrequency.Blank);
              break;
            }

            if (
              activeCard.cardBehavior === CardBehavior.singleTransaction ||
              activeCard.cardBehavior === CardBehavior.neverReset
            ) {
              rowArray.push(ExportCardLimitFrequency.Never);
            } else {
              rowArray.push(ExportCardLimitFrequency.Monthly);
            }
            break;
          }
          case "templateName": {
            const activeCard = user.cards?.length
              ? GetUsers.getActiveCard(user, cardsData, ctx)
              : null;

            rowArray.push(
              activeCard?.templateID && activeCard?.templateName ? activeCard.templateName : "",
            );
            break;
          }
          case "cardLock": {
            if (!user.cards?.length) {
              rowArray.push(ExportCardLockStatus.Blank);
              break;
            }

            const activeCard = GetUsers.getActiveCard(user, cardsData, ctx);

            if (!activeCard) {
              rowArray.push(ExportCardLockStatus.Blank);
              break;
            }

            if (activeCard.statusCode === CardStatus.Inactive) {
              rowArray.push(
                activeCard.isAdminLocked
                  ? ExportCardLockStatus.AdminLock
                  : ExportCardLockStatus.Lock,
              );
            } else {
              rowArray.push(ExportCardLockStatus.NotLocked);
            }

            break;
          }
          case "cardLimit": {
            // get card limit if active card exists
            // requirements will be updated later
            if (user.cards?.length) {
              const activeCard = GetUsers.getActiveCard(user, cardsData, ctx);

              const activeLimitChangeEvent = activeCard?.scheduledEvents?.find(
                (event) => event.type === "limit-change" && event.status === "active",
              ) as ScheduledCardLimitEvent | undefined;

              const limitInCents = activeLimitChangeEvent?.originalLimit ?? activeCard?.limit;
              const limitInDollars = Number(limitInCents) ? Number(limitInCents) / 100 : "";
              rowArray.push(limitInDollars);
              break;
            }
            rowArray.push("");
            break;
          }
          case "defaultApprover": {
            const DAData = users?.find(({ ID }) => ID === user.defaultApprover?.ID);
            rowArray.push(GetUsers.processExportValue(DAData?.emailAddress ?? ""));
            break;
          }
          case "address1": {
            const data = user.billingAddress;
            rowArray.push(GetUsers.processExportValue(data?.address ?? ""));
            break;
          }
          case "address2":
          case "city":
          case "state":
          case "country": {
            const data = user.billingAddress;
            rowArray.push(GetUsers.processExportValue(data?.[head] ?? ""));
            break;
          }
          case "zipCode": {
            const data = user.billingAddress;
            rowArray.push(GetUsers.processExportValue(data?.postalCode ?? ""));
            break;
          }
          case "costCenters": {
            // multiple
            const data = structuredClone(user.costCenters) || [];
            data.length = countsForMultiColumns.costCenters;
            rowArray.push(
              data
                ?.map((item) => {
                  const currentCC = allCostCentersMap[item.ID];
                  return GetUsers.processExportValue(currentCC?.name || (item?.name ?? ""));
                })
                .toString(),
            );
            break;
          }
          case "insightsCostCenter": {
            // multiple
            const data = structuredClone((user.insightsViewerOf as any)?.costCenters) || [];
            data.length = countsForMultiColumns.insightsCostCenter;
            rowArray.push(
              data
                ?.map((item) => {
                  const currentCC = allCostCentersMap[item.ID];
                  return GetUsers.processExportValue(currentCC?.name || (item?.name ?? ""));
                })
                .toString(),
            );
            break;
          }
          case "defaultCostCenter": {
            const ID = user.defaultCostCenter?.ID;
            const currentCC = ID ? allCostCentersMap[ID] : null;
            rowArray.push(
              GetUsers.processExportValue(currentCC?.name || (user.defaultCostCenter?.name ?? "")),
            );
            break;
          }
          case "welcomeEmail": {
            rowArray.push("No");
            break;
          }
          case "reimbursementPolicy": {
            const value =
              user.reimbursementPolicy === UserReimbursementPolicies.Indirect ? "Indirect" : "";
            rowArray.push(value);
            break;
          }
          default: {
            // 'firstName','lastName','emailAddress','employeeID','phone'
            rowArray.push(GetUsers.processExportValue(user[head] ?? ""));
            break;
          }
        }
      });

      // @ts-expect-error TS2345
      resultArray.push(rowArray);
    }

    // @ts-expect-error TS2322
    resultArray[0] = resultArray[0].split(",");

    let downloadURI = null;

    if (resultArray.length > 1) {
      // externalBucket variable already includes orgID as a folder
      // bucket variable don't, so we need to add it manually to avoid
      // writing each org to the same file
      const externalBucketUsersFilePath = "Users.csv";
      const usersFilePath = `users-exports/${orgID}/${Utils.newID()}/Users.csv`;
      const bucket = ImportUsers.getBucketName(ctx);
      const bufferForS3 = Buffer.from(resultArray.join("\r\n"));
      // @ts-expect-error TS18048
      await ctx.params.s3UtilsV2.writeFile(bucket, usersFilePath, bufferForS3);
      if (externalBucket) {
        // @ts-expect-error TS18048
        await ctx.params.s3UtilsV2.writeFile(
          externalBucket,
          externalBucketUsersFilePath,
          bufferForS3,
        );
      }
      // @ts-expect-error TS18048
      downloadURI = await ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", usersFilePath);
    }
    return ApiResponse.ok({ downloadURI });
  }

  private static getActiveCard(user: IUser, cardsData, ctx: IContext): ICard {
    const disableForStatus = new Set([
      "Lost",
      "Stolen",
      "Closed",
      "LostCardNotCaptured",
      "StolenCardNotCaptured",
      "FraudBlocked",
    ]);
    const activeCardID = user.cards.find((cardID) => {
      const currentCardInfo = cardsData.get(cardID);
      return (
        currentCardInfo &&
        !disableForStatus.has(currentCardInfo.statusCode) &&
        currentCardInfo.cardFormat === "physical"
      );
    });
    ctx.logger.verbose(`Found active card ID for user ${user.ID}`, { activeCardID });
    return cardsData.get(activeCardID);
  }

  private static replaceQuotes(v?: string) {
    return v?.replace(/["]/g, '""');
  }

  private static processExportValue(value?: string) {
    return value?.includes(",") || value?.includes('"')
      ? `"${GetUsers.replaceQuotes(value)}"`
      : value;
  }

  static async getExtractedUsersByTravelArranger_private(
    request: IRequest,
    ctx: IContext,
  ): Promise<ApiResponse<IUser[]>> {
    const userId = request.pathParams?.userID;
    if (!userId) {
      throw ApiResponse.parameterRequired("userID");
    }

    const includeArchived = Utils.asBool(
      request.queryParams?.includearchived ??
        request.queryParams?.includeArchived ?? // FIXME: query params should be all lower case
        "false",
    );
    const onlyGuestsTravelers = Utils.asBool(
      request.queryParams?.onlygueststravelers ??
        request.queryParams?.onlyGuestsTravelers ?? // FIXME: query params should be all lower case
        "false",
    );
    const user = await UserUtilities.getUserByID(userId, ctx);
    const { orgID } = ctx.user;
    // @ts-expect-error TS2339
    const { useCacheInjector } = ctx.params;

    if (!user) {
      throw ApiResponse.notFound("User not found");
    }

    const usersByTravelArranger = await UserUtilities.extractUserIDsByTravelArranger(ctx, {
      user,
      orgID,
      useCacheInjector,
      onlyGuestsTravelers,
      includeArchived,
    });

    return ApiResponse.ok(usersByTravelArranger);
  }

  static async getAllUserOrgs(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    const onlyIDs = Utils.asBool(request.queryParams?.onlyids ?? "false");

    let { loginID } = ctx.user;
    const { constraints } = ctx.user;

    const isAllowedToUseQueryParams = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.users.read, Permissions.users.edit],
    });

    if (isAllowedToUseQueryParams && request.queryParams?.loginid) {
      loginID = request.queryParams?.loginid;
    }

    if (constraints?.users) {
      constraints.users.read = "unconstrained";
    }

    const data = await UserUtilities.getAllUserOrgs(ctx, { loginID, onlyIDs });
    return ApiResponse.ok(data);
  }

  static async getAllUserOrgs_private(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    let loginID: string;
    const ID = request.pathParams?.userID;
    if (!ID) {
      throw ApiResponse.parameterRequired("userID");
    }
    const idType = UserUtilities.getIDType(ID);

    if (idType === "loginID") {
      loginID = ID;
    } else {
      const { loginID: userLoginID } = await UserUtilities.getUserByID(ID, ctx);
      loginID = userLoginID;
    }

    if (ctx.user.constraints?.users) {
      ctx.user.constraints.users.read = "unconstrained";
    }

    const data = await UserUtilities.getAllUserOrgs(ctx, { loginID });
    return ApiResponse.ok(data);
  }

  static async getInfoForPreTokenGeneration_private(
    _request: IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    try {
      const users: IUserWithData[] = await UserUtilities.getUsersByLoginID(ctx, ctx.user.loginID);
      const unformattedUser = users.find((u) => u.ID === ctx.user.ID);
      if (!unformattedUser) {
        throw ApiResponse.notFound(`Failed to get user ${ctx.user.ID}.`);
      }
      const user = UserUtilities.formatUserForReturn(unformattedUser);
      ctx.user.orgID = user.orgID;

      // CR users have orgID=* instead of a valid UUID. This will cause getAllUserOrgs to throw an error.
      if (user.orgID === "*" || user.orgID === "0000") {
        throw ApiResponse.invalidRequest("CR Users do not have a valid orgID.");
      }

      const userOrgs = await UserUtilities.getAllUserOrgs(ctx, { loginID: user.loginID, users });
      const currentOrg = userOrgs.find((o) => o.orgID === user.orgID);

      return ApiResponse.ok({
        user,
        org: {
          ID: currentOrg?.orgID,
          name: currentOrg?.orgName,
          sandbox: currentOrg?.sandbox,
        },
        userOrgs,
      });
    } catch (err) {
      ctx.logger.error("Error in getInfoForPreTokenGeneration_private!", { error: err });
      throw ApiResponse.fromError(err);
    }
  }
}
