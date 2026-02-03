import type { SecretsManager } from "aws-sdk/clients/all";
import _ from "lodash";
import type { DateTime } from "luxon";

import {
  TMCName,
  TravelDataUtils,
  Users,
  type IOrganization,
  type ISpotnanaFields,
} from "@core/center-sdk";
import {
  CIDError,
  getHttpClient,
  ITravelArrangerScope,
  ITravelArrangerUserTypes,
  RoleCode,
  Time,
  Utils,
  type AxiosRequestConfig,
  type IContext,
  type IEntityReference,
  type IUser,
  type IUserEventData,
  type IUserReference,
  type THttpMethod,
} from "@core/common";

import { BaseTMC } from "../../internal";
import {
  SyncTravelArrangersRolesEventENUM,
  type CreateResponse,
  type CreateUserResponse,
  type HttpOptions,
  type LegalEntitiesResponse,
  type LegalEntity,
  type LegalEntityCreate,
  type LoyaltyProgramsOption,
  type Organization,
  type OrganizationCreate,
  type OrganizationResponse,
  type SpotnanaProcessOrgResponse,
  type SyncTravelArrangersRolesByUsersCenterIDs,
} from "./interfaces";
import {
  ListOrganisationTripsRequestPnrTypeEnum,
  LoyaltyInfoTypeEnum,
  PhoneNumberCountryCodeSourceEnum,
  PhoneNumberTypeEnum,
  PolicyTypeEnum,
  RoleConfigRoleTypeEnum,
  UserCreateRequestPersonaEnum,
  type BasicTripInfo,
  type BusinessInfo,
  type ComSpotnanaObtMasterModelsAirApplicableLoyaltyResponse,
  type ComSpotnanaObtMasterModelsArrayOfReference,
  type ComSpotnanaObtMasterModelsHotelApplicableLoyaltyResponse,
  type ComSpotnanaObtMasterModelsPolicyBasicInfo,
  type ComSpotnanaObtMasterModelsTravelerConfigForArranger,
  type ComSpotnanaProtoV1ObtCommonOffice,
  type ComSpotnanaProtoV1ObtProfileReadOrganizationResponse,
  type CostCenter,
  type CreateCostCenterRequest,
  type CreateOfficeRequest,
  type EmergencyContactInfo,
  type EntityId,
  type ListOrganisationTripsRequest,
  type ListTripsRequest,
  type ListUsersRequest,
  type LoyaltyInfo,
  type MembershipInfo,
  type Name,
  type NotificationPreferences,
  type Office,
  type OfficeV2,
  type OrgTripInfo,
  type PhoneNumber,
  type Policy,
  type Reference,
  type RoleConfig,
  type RolesConfig,
  type SearchTravelerResponse,
  type TravelPreferences,
  type TripDetailsResponse,
  type User,
  type UserApplicablePolicies,
  type UserBasicInfo,
  type UserCreateRequest,
  type UserGroup,
  type UserInfo,
  type UserProfile,
} from "./swaggerTypes";
import { getCorrectRegionCode } from "./utils";

// We have only one set of spotnana credentials, so we can allow the
// authToken to be shared between different instances of the TMC class.
let authToken: string | undefined;

/**
 * See: https://apis.spotnana.com/api/version2.html
 */
export class SpotnanaTMC extends BaseTMC {
  readonly tmcName = TMCName.spotnana;

  constructor(ctx: IContext, org: IOrganization, secretsManager?: SecretsManager) {
    super(ctx, org, secretsManager);

    this.baseURL =
      this.ctx.env === "prod" ? "https://api.spotnana.com" : "https://apis.spotnana.com";
  }

  private getBaseURL(): string {
    if (this.ctx.env === "prod") return "https://api.spotnana.com";

    return "https://apis.spotnana.com";
  }

  async getToken(forceRefresh = false): Promise<string> {
    if (forceRefresh || !authToken) {
      if (!forceRefresh) {
        authToken = await this.getCachedAuthToken(60 * 10 /* 10 minutes, in seconds */);
        if (authToken) {
          return authToken;
        }
      }

      const secretParams = {
        SecretId: `tmc-access-key.${this.ctx.env}.${this.tmcName}`,
      };
      let secretResponse: {
        clientId: string;
        clientSecret: string;
      };
      try {
        const secretData = await this.secretsManager.getSecretValue(secretParams).promise();
        secretResponse = JSON.parse(secretData.SecretString!);
      } catch (awsError) {
        this.logger.error("Failed to acquire secret:", { error: awsError });
        throw new CIDError("Failed to acquire AWS secret", { cause: awsError });
      }

      const res: any = await getHttpClient(this.ctx)
        .post(`${this.getBaseURL()}/get-auth-token`, {
          clientId: secretResponse.clientId,
          clientSecret: secretResponse.clientSecret,
        })
        .catch((err) => {
          const error = new CIDError("Failed to get auth token from Spotnana", {
            cause: err,
          });
          this.logger.error(error.message, { error });
          throw error;
        });

      if (forceRefresh) {
        this.ctx.logger.info("TMC.Spotnana token refresh succeeded");
      }

      authToken = res.data.token;
      if (!authToken) {
        const errMsg = "No auth token returned from Spotnana auth request";
        const errData = { responseData: res.data };
        this.logger.error(errMsg, errData);
        throw new CIDError(errMsg, { details: errData });
      }

      await this.cacheAuthToken(authToken);
    }
    return authToken;
  }

  async getTMCTokenExchange(accessToken: string) {
    const secretParams = {
      SecretId: `tmc-access-key.${this.ctx.env}.${this.tmcName}`,
    };
    let secretResponse: {
      clientId: string;
      clientSecret: string;
    };
    try {
      const secretData = await this.secretsManager.getSecretValue(secretParams).promise();
      secretResponse = JSON.parse(secretData.SecretString!);
    } catch (awsError) {
      this.logger.error("Failed to acquire secret:", { error: awsError });
      throw new CIDError("Failed to acquire AWS secret", { cause: awsError });
    }
    const url = "v2/auth/oauth-token";
    const options: HttpOptions = {
      skipAuthorization: false,
      headers: {
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded",
      },
      queryParams: {
        grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
        audience: "center",
        subject_token: accessToken,
        scope: "openid",
        subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
        client_id: secretResponse?.clientId,
        client_secret: secretResponse?.clientSecret,
      },
    };
    return await this.callAPI("POST", url, null, options);
  }

  // eslint-disable-next-line max-params
  async callAPI(
    method: THttpMethod,
    url: string,
    body: any,
    options?: HttpOptions | null,
  ): Promise<any> {
    authToken = await this.getToken();

    const requestLogger = function (request: AxiosRequestConfig) {
      return `Request URL: ${request.url}, request body: ${
        request.data ? JSON.stringify(request.data) : "No Body"
      }`;
    };
    // We currently only retry for token errors, so there is no point in
    // looping too many times. If we ever retry for other errors, this value
    // should be increased (and incremental backoff delays added).
    let request: AxiosRequestConfig;
    const maxRetries = 2;
    let retries = 0;
    let response: any;
    while (retries < maxRetries) {
      let headers: Record<string, string> = {
        "content-type": "application/json",
      };
      //Custom headers for request
      if (options?.headers) {
        headers = _.merge(headers, options?.headers);
      }
      //Authorization headers
      if (!options?.skipAuthorization) {
        headers.authorization = `Bearer ${authToken}`;
      }
      request = {
        method,
        headers,
        url: `${this.getBaseURL()}/${url}`,
        data: body,
        validateStatus: function (/* status: number */) {
          // resolve on error status codes instead of reject
          return true;
        },
      };

      // Add query params to request
      if (options?.queryParams) {
        request.params = options?.queryParams;
      }

      try {
        response = await getHttpClient(this.ctx).request(request);
      } catch (err: any) {
        this.logger.error(
          `TMC.Spotnana request unexpected error. Error: ${err}. ${requestLogger(request)}`,
          {
            error: err,
          },
        );
        if (err?.response) {
          // we are not likely to get here, but if we do we can proceed
          ({ response } = err);
        } else {
          // with validateStatus we resolve HTTP error codes instead of reject
          // so if we got here, we likely have operational error
          // ETIMEDOUT | ECONNABORTED etc
          const errorMessage = err?.code || "UNKNOWN_ERROR";
          throw new CIDError(`TMC.Spotnana request error. ${errorMessage}`, {
            details: { error: err, request },
          });
        }
      }

      const statusCode = response.status;

      // Catching expired token
      const errorMessage = response.data?.errorCode;
      if (statusCode === 401 || errorMessage === "USER_NOT_AUTHENTICATED") {
        this.logger.info("TMC.Spotnana request expired token detected. Requesting a new one");
        await this.getToken(true); // force a token refresh
        retries++;
        continue;
      } else if (statusCode == 429) {
        retries++;
        await Utils.wait(5000);
      } else if (statusCode < 200 || statusCode >= 400) {
        this.logger.error(
          `TMC.Spotnana request error. HTTP Code: ${statusCode}. Error: ${JSON.stringify(
            response.data,
          )}. ${requestLogger(request)}`,
        );
        throw new CIDError(`TMC.Spotnana request error. ${errorMessage}`, {
          details: { response, request },
        });
      }

      return response.data;
    }
    const error = new CIDError("Failed to perform Spotnana API call", {
      details: { method, url, retries },
    });
    this.logger.error(error.message, { error });
    throw error;
  }

  async createUser(userObject: IUserEventData): Promise<CreateUserResponse> {
    try {
      this.logger.info("Creating user in Spotnana");
      const url = "v2/users";

      const body: UserCreateRequest = {
        personalInfo: {
          name: {
            given: userObject.firstName!,
            family1: userObject.lastName!,
          },
          email: userObject.emailAddress,
        },
        businessInfo: {
          email: userObject.emailAddress!,
          legalEntityRef: {
            id: this.org.partnerFields!.spotnana!.legalEntityID,
          },
          organizationRef: {
            id: this.org.partnerFields!.spotnana!.orgID,
          },
        },
        persona: UserCreateRequestPersonaEnum.EMPLOYEE,
      };

      if (userObject?.tmcCostCenterID) {
        _.set(body, "businessInfo.costCenterRef.id", userObject?.tmcCostCenterID);
      } else {
        this.ctx.logger.error("creating user without cost center ID");
      }

      if (userObject?.office) {
        _.set(body, "businessInfo.officeRef.id", userObject?.office);
      }

      if (userObject?.tmcDefaultApproverId) {
        _.set(body, "businessInfo.managerRef.id", userObject?.tmcDefaultApproverId);
      }

      // No phone sync for now
      // if (userObject.phone) {
      // 	_.set(body, 'employee.userBusinessInfo.phoneNumbers[0].rawInput', userObject.phone);
      // }

      // TODO: Uncomment when there will a way around an issue that there is no department ID in our user objects
      // if (userObject.department) {
      // 	body.employee!.userBusinessInfo!.department = {
      // 		name: userObject.department
      // 	}
      // }

      const response: EntityId = await this.callAPI("POST", url, body, null);
      const newUserID = response.id;

      await this.updatePoliciesForUser(newUserID, userObject);

      return { ID: newUserID };
    } catch (err) {
      this.ctx.logger.error("Create user error: ", { error: _.omit(err as any, "details") });
      throw CIDError.fromError(err);
    }
  }

  async updateUser(userUpdates: IUserEventData, userObject: IUser) {
    try {
      enum EmployeeUpdatableProperties {
        "EMAIL" = "EMAIL",
        "NAME" = "NAME",
        // 'DEPARTMENT' = 'DEPARTMENT',
        // 'PHONE_NUMBERS' = 'PHONE_NUMBERS',
        "COST_CENTER" = "COST_CENTER",
        "OFFICE" = "OFFICE",
        "APPROVER" = "APPROVER",
      }
      const updateTypes: EmployeeUpdatableProperties[] = new Array<EmployeeUpdatableProperties>();
      const userID = userObject.integrationInfo?.spotnana?.externalID;

      const updatesPersonalInfo = {};
      const updatesBusinessInfo = {};
      if (_.includes(userUpdates.changes, "emailAddress")) {
        updateTypes.push(EmployeeUpdatableProperties.EMAIL);
        _.set(updatesBusinessInfo, "email", userUpdates.emailAddress);
        _.set(updatesPersonalInfo, "email", userUpdates.emailAddress);
      }

      if (_.includes(userUpdates.changes, "firstName")) {
        updateTypes.push(EmployeeUpdatableProperties.NAME);
        _.set(updatesPersonalInfo, "name.given", userUpdates.firstName);
      }

      if (_.includes(userUpdates.changes, "lastName")) {
        updateTypes.push(EmployeeUpdatableProperties.NAME);
        _.set(updatesPersonalInfo, "name.family1", userUpdates.lastName);
      }

      if (_.includes(userUpdates.changes, "defaultCostCenter") && userUpdates?.tmcCostCenterID) {
        updateTypes.push(EmployeeUpdatableProperties.COST_CENTER);
        _.set(updatesBusinessInfo, "costCenterRef.id", userUpdates?.tmcCostCenterID);
      }

      if (_.includes(userUpdates.changes, "office") && userUpdates?.office) {
        updateTypes.push(EmployeeUpdatableProperties.OFFICE);
        _.set(updatesBusinessInfo, "officeRef.id", userUpdates.office);
      }

      if (_.includes(userUpdates.changes, "tmcDefaultApproverId")) {
        updateTypes.push(EmployeeUpdatableProperties.APPROVER);
        if (userUpdates?.tmcDefaultApproverId) {
          _.set(updatesBusinessInfo, "managerRef.id", userUpdates.tmcDefaultApproverId);
        }
      }

      if (updateTypes.length !== 0 && userID) {
        const spotnanaUserObject = await this.getUserByID(userID);

        this.logger.info("Updating user in Spotnana");
        const urlBusinessInfo = `v2/users/${userID}/business-info`;
        const urlPersonalInfo = `v2/users/${userID}/personal-info`;

        const bodyBusinessInfo: BusinessInfo = {
          email: userObject.emailAddress,
          legalEntityRef: {
            id: this.org.partnerFields!.spotnana!.legalEntityID,
          },
          organizationRef: {
            id: this.org.partnerFields!.spotnana!.orgID,
          },
          // employeeId should match the one that was used during user creation. It's immutable on Spotnana side
          employeeId: spotnanaUserObject?.businessInfo?.employeeId,
        };

        if (!updateTypes.includes(EmployeeUpdatableProperties.APPROVER)) {
          bodyBusinessInfo.managerRef = spotnanaUserObject?.businessInfo?.managerRef;
        }

        if (!updateTypes.includes(EmployeeUpdatableProperties.COST_CENTER)) {
          bodyBusinessInfo.costCenterRef = spotnanaUserObject?.businessInfo?.costCenterRef;
        }

        const bodyPersonalInfo: UserBasicInfo = {
          email: userObject.emailAddress,
          name: {
            given: userObject.firstName,
            family1: userObject.lastName,
          },
        };

        _.merge(bodyBusinessInfo, updatesBusinessInfo);
        _.merge(bodyPersonalInfo, updatesPersonalInfo);

        await this.callAPI("PUT", urlBusinessInfo, bodyBusinessInfo, null);
        await this.callAPI("PUT", urlPersonalInfo, bodyPersonalInfo, null);
      }

      if (_.includes(userUpdates.changes, "travelPolicies")) {
        await this.updatePoliciesForUser(userID!, userUpdates);
      }

      return { ID: userID! };
    } catch (err) {
      this.ctx.logger.error("Update user error: ", { error: err });
      throw CIDError.fromError(err);
    }
  }

  async deleteUser(userID: string) {
    const url = `v2/users/${userID}`;
    await this.callAPI("DELETE", url, null, null);
  }

  /**
   * Activate a User in Spotnana, fallback to old style create to re-activate
   * @param {string} userID - spotnana userId of user we are attempting to activate
   * @param {IUserEventData} userObject - userObject used for create
   */
  async activateUser(userID: string, userObject?: IUserEventData): Promise<CreateUserResponse> {
    try {
      const url = `v2/users/${userID}/activate`;
      await this.callAPI("POST", url, null, null);

      return { ID: userID };
    } catch (err: any) {
      // PROD hasn't migrated over to this API, so if endpoint return 404 without errorCode use old style
      // TODO: REMOVE afer Prod deployment ~20230614
      if (
        err?.details?.response?.status === 404 &&
        _.isNil(err?.details?.response?.data?.errorCode) &&
        userObject
      ) {
        return this.createUser(userObject);
      }
      this.ctx.logger.error("Reactivate user error: ", { error: err });
      throw CIDError.fromError(err);
    }
  }

  async getUserByID(userID: string): Promise<UserProfile> {
    const url = `v2/users/${userID}`;
    return await this.callAPI("GET", url, null, null);
  }

  async getUserBusinessInfo(userID: string): Promise<BusinessInfo> {
    const url = `v2/users/${userID}/business-info`;
    return await this.callAPI("GET", url, null, null);
  }

  async getUserRoleByID(userID: string): Promise<RolesConfig> {
    const url = `v2/users/${userID}/roles`;
    return await this.callAPI("GET", url, null, null);
  }

  async updateTraveler(userID: string, travelerObject: User) {
    const url = `v2/users/${userID}/personal-info`;
    await this.callAPI("PUT", url, travelerObject, null);
  }

  async getTraveler(userID: string): Promise<User> {
    const url = `v2/users/${userID}/personal-info`;
    return await this.callAPI("GET", url, null, null);
  }

  async getTravelPreferences(userID: string): Promise<TravelPreferences> {
    const url = `v2/users/${userID}/travel-preferences`;
    return await this.callAPI("GET", url, null, null);
  }

  async getNotificationPreferences(userID: string): Promise<NotificationPreferences> {
    const url = `v2/users/${userID}/notification-preferences`;
    return await this.callAPI("GET", url, null, null);
  }

  async updateUserNotificationPreferences(
    userID: string,
    body: NotificationPreferences,
  ): Promise<void> {
    const url = `v2/users/${userID}/notification-preferences`;
    return await this.callAPI("PUT", url, body, null);
  }

  async updateTravelPreferences(userID: string, travelPreferencesObject: TravelPreferences) {
    const url = `v2/users/${userID}/travel-preferences`;
    await this.callAPI("PUT", url, travelPreferencesObject, null);
  }

  async getLoyaltyPrograms(userID: string): Promise<LoyaltyInfo[]> {
    const url = `v2/users/${userID}/membership-info`;
    const response: MembershipInfo = await this.callAPI("GET", url, null, null);

    // add name for loyaltyPrograms
    const result: any[] = [];
    let airLoyaltyPrograms: LoyaltyProgramsOption[];
    let hotelLoyaltyPrograms: LoyaltyProgramsOption[];
    let carLoyaltyPrograms: LoyaltyProgramsOption[];
    if (response?.membershipInfos) {
      if (
        response?.membershipInfos?.some(
          (item) =>
            item.type === LoyaltyInfoTypeEnum.AIR || item.type === LoyaltyInfoTypeEnum.HOTEL,
        )
      ) {
        const [air, hotel] = await Promise.all([
          this.getAirLoyaltyPrograms(),
          this.getHotelLoyaltyPrograms(),
        ]);
        airLoyaltyPrograms = air;
        hotelLoyaltyPrograms = hotel;
      }

      if (response?.membershipInfos?.some((item) => item.type === LoyaltyInfoTypeEnum.CAR)) {
        carLoyaltyPrograms = TravelDataUtils.getCarLoyaltyPrograms();
      }

      response?.membershipInfos?.forEach((item) => {
        switch (item.type) {
          case LoyaltyInfoTypeEnum.AIR:
            result.push({
              ...item,
              name: airLoyaltyPrograms?.find((air) => air?.ID === item?.issuedBy)?.name,
            });
            break;
          case LoyaltyInfoTypeEnum.HOTEL:
            result.push({
              ...item,
              name: hotelLoyaltyPrograms?.find((hotel) => hotel?.ID === item?.issuedBy)?.name,
            });
            break;
          case LoyaltyInfoTypeEnum.CAR:
            result.push({
              ...item,
              name: carLoyaltyPrograms?.find((car) => car?.ID === item?.issuedBy)?.name,
            });
            break;
          default:
            break;
        }
      });
    }

    return result;
  }

  async getAirLoyaltyPrograms(): Promise<LoyaltyProgramsOption[]> {
    const url = "v2/air/loyalty-programs";
    const response: ComSpotnanaObtMasterModelsAirApplicableLoyaltyResponse = await this.callAPI(
      "GET",
      url,
      null,
      null,
    );
    return response?.loyaltyPrograms.map((item) => ({
      ID: item.airlineCode,
      name: item.airlineName,
    }));
  }

  async getHotelLoyaltyPrograms(): Promise<LoyaltyProgramsOption[]> {
    const url = "v2/hotel/loyalty-programs";
    const response: ComSpotnanaObtMasterModelsHotelApplicableLoyaltyResponse = await this.callAPI(
      "GET",
      url,
      null,
      null,
    );
    return response?.loyaltyPrograms.map((item) => ({
      ID: item.loyaltyCode,
      name: item.programName,
    }));
  }

  async updateLoyaltyPrograms(userID: string, update: LoyaltyInfo[] | []): Promise<void> {
    const url = `v2/users/${userID}/membership-info`;
    const body = {
      membershipInfos: update,
    };
    await this.callAPI("PUT", url, body, null);
  }

  // Spotnana pages start from number 1
  async getUsersList(orgID: string, page = 1): Promise<UserInfo[]> {
    const url = "v2/employee/list";

    const body: ListUsersRequest = {
      numResultsPerPage: 100,
      organizationId: {
        id: orgID,
      },
      pageNumber: page,
    };

    const result = await this.callAPI("POST", url, body, null);
    let acc = result.userInfos;
    if (result.numPages > page) {
      const pageRes = await this.getUsersList(orgID, ++page);
      acc = [...pageRes, ...result.userInfos];
    }

    return acc;
  }

  async updateUserRole(userID: string, updates: RolesConfig): Promise<void> {
    this.ctx.logger.verbose(`Update user role for user ${userID}: `, updates);
    const url = `v2/users/${userID}/roles`;

    const body: RolesConfig = updates;

    return await this.callAPI("PUT", url, body, null);
  }

  async updateTravelArrangerOrTravelManagerRoles(
    updatedUser: IUserEventData,
    spotnanaUserID: string,
    ignoreTAUpdate: boolean,
  ) {
    this.logger.info("Update role for Spotnana user: ", { spotnanaUserID, updatedUser });

    if (!spotnanaUserID) {
      this.ctx.logger.error(
        "The Travel Arranger is in the Center, but not in Spotnana. Unable to update roles.",
        updatedUser?.ID,
      );

      return;
    }

    const updatedUserRoles = updatedUser.roles!;
    const updatedUserRolesArrangerUserType = updatedUser?.travelArrangerOfInfo?.userType;
    const updatedUserRolesArrangerScope = updatedUser?.travelArrangerOfInfo?.scope;
    const updatedRoles: RolesConfig = { roles: [] };
    if (updatedUserRoles?.includes(RoleCode.TM)) {
      updatedRoles?.roles?.push({
        roleType: RoleConfigRoleTypeEnum.COMPANY_ADMIN,
      });

      await this.updateUserRole(spotnanaUserID, updatedRoles);
      return;
    }
    if (
      this.ctx.user.hasToggle("web.ui.travel.guestTraveler") &&
      updatedUserRoles?.includes(RoleCode.travelArranger) &&
      updatedUserRolesArrangerScope === ITravelArrangerScope.Company &&
      updatedUserRolesArrangerUserType === ITravelArrangerUserTypes.All
    ) {
      updatedRoles?.roles?.push({
        roleType: RoleConfigRoleTypeEnum.COMPANY_TRAVEL_ARRANGER,
      });
      await this.updateUserRole(spotnanaUserID, updatedRoles);
      return;
    }

    const arrangerFor: ComSpotnanaObtMasterModelsTravelerConfigForArranger[] = [];

    const travelArrangerOf: IUserReference[] = _.get(updatedUser, "travelArrangerOf") || [];
    const haveNoSpotnanaUserID: string[] = [];

    // TODO: deprecate travelArrangerOf once every org uses web.ui.travel.guestTraveler toggle
    // handle 'travelArrangerOf' first, take users from this array
    if (
      travelArrangerOf.length &&
      !ignoreTAUpdate &&
      !this.ctx.user.hasToggle("web.ui.travel.guestTraveler")
    ) {
      const travelArrangerOfIDs = travelArrangerOf?.map((item: any) => item.ID);
      if (travelArrangerOfIDs?.length) {
        const users = await Users.getAllInOrg(this.ctx);
        const centerOrgUsers: Record<string, IUser> = {};
        users.items.forEach((user: IUser) => (centerOrgUsers[user.ID] = user));
        for (const ID of travelArrangerOfIDs) {
          const user = centerOrgUsers[ID];
          if (user?.integrationInfo?.spotnana?.externalID) {
            arrangerFor.push({
              userId: user?.integrationInfo?.spotnana?.externalID,
            });
          } else {
            if (user?.ID) haveNoSpotnanaUserID.push(user.ID);
          }
        }
      }
    }

    // handle new 'travelArrangerOfInfo' property then
    if (
      !_.isEmpty(updatedUser.travelArrangerOfInfo) &&
      updatedUserRoles.includes(RoleCode.travelArranger) &&
      !ignoreTAUpdate &&
      this.ctx.user.hasToggle("web.ui.travel.guestTraveler")
    ) {
      const travelArrangerOfUsers: IUser[] = await Users.getTravelArrangerUsers(this.ctx, {
        userID: updatedUser.ID!,
      });
      if (travelArrangerOfUsers?.length) {
        for (const user of travelArrangerOfUsers) {
          const externalID =
            user.ID === updatedUser.ID
              ? spotnanaUserID
              : user.integrationInfo?.spotnana?.externalID;

          if (externalID) {
            arrangerFor.push({
              userId: externalID,
            });
          } else {
            if (user?.ID) haveNoSpotnanaUserID.push(user.ID);
          }
        }
      }
    }

    if (haveNoSpotnanaUserID.length) {
      // This is actionable - user sync on org level should be run to fix this
      // TODO: rethink how to handle this case. Maybe resync users in org, and then handle travel arranger sync again
      this.ctx.logger.error(
        "All users in the org should have Spotnana external id. Unable to add user(s) to role",
        {
          haveNoSpotnanaUserID,
          updatedUser,
          updateTravelArrangerOrTravelManagerRoles: true,
        },
      );
    }
    if (arrangerFor.length) {
      const travelerArrangerRole: RoleConfig = {
        roleType: RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
        roleMetadata: {
          travelArrangerMetadata: {
            arrangerFor: _.uniqBy(arrangerFor, "userId"),
          },
        },
      };
      updatedRoles?.roles?.push(travelerArrangerRole);
    }

    await this.updateUserRole(spotnanaUserID, updatedRoles);
  }

  async updatePoliciesForUser(spotnanaUserID: string, event: IUserEventData) {
    if (_.isNil(event.travelPolicies)) {
      return;
    }

    const spotnanaOrgID = this.org.partnerFields?.spotnana?.orgID;
    if (_.isNil(spotnanaOrgID)) {
      this.logger.warn(
        "Spotnana integration is not set up for organization. Could not update user's travel policies",
        event.ID,
      );

      return;
    }

    const unprocessedPolicyIDs = new Set(event.travelPolicies);
    const currentUserPolicies = await this.getUserPolicies(spotnanaUserID);

    for (const policy of currentUserPolicies) {
      if (unprocessedPolicyIDs.delete(policy.id)) {
        // User is already in this policy, so we don't need to do anything
        continue;
      }

      await this.removeUserFromPolicy(spotnanaOrgID, spotnanaUserID, policy.id);
    }

    for (const policyID of unprocessedPolicyIDs) {
      await this.upsertUserToPolicy(spotnanaOrgID, spotnanaUserID, policyID);
    }
  }

  private getMappedUsersBySpotnanaIDPresence(users: Partial<IUser>[]) {
    return _.reduce(
      users,
      (acc, user) => {
        const spotnanaID = _.get(user, "integrationInfo.spotnana.externalID");
        acc[`with${spotnanaID ? "" : "out"}SpotnanaId`].push(user);
        return acc;
      },
      {
        withSpotnanaId: [] as Partial<IUser>[],
        withoutSpotnanaId: [] as Partial<IUser>[],
      },
    );
  }

  private isUserGuestForGivenTravelArranger = (
    user: Partial<IUser>,
    travelArranger: Partial<IUser>,
  ): boolean => {
    const userCostCentersIDs = _.get(user, "costCenters", []).map((costCenter) => costCenter.ID);
    const isGuestTraveler = this.isGuest(user);
    const travelArrangerUsersIDs = _.get(
      travelArranger,
      "travelArrangerOfInfo.users",
      [] as IUserReference[],
    ).map((u: IUserReference) => u.ID);
    const travelArrangerCostCentersIDs = _.get(
      travelArranger,
      "travelArrangerOfInfo.costCenters",
      [],
    ).map((costCenter: IEntityReference) => costCenter.ID);
    const travelArrangerScope: ITravelArrangerScope = _.get(
      travelArranger,
      "travelArrangerOfInfo.scope",
    )!;

    // find out if the user is guestTraveler for given travelArranger
    switch (_.get(travelArranger, "travelArrangerOfInfo.userType")) {
      case ITravelArrangerUserTypes.SelectedUsers:
        return travelArrangerUsersIDs.includes(user.ID!);
      case ITravelArrangerUserTypes.Employees:
        if (isGuestTraveler) {
          return false;
        }

        if (travelArrangerScope === ITravelArrangerScope.Company) {
          return true;
        }

        return !!_.intersection(travelArrangerCostCentersIDs, userCostCentersIDs).length;
      case ITravelArrangerUserTypes.GuestTravelers:
        if (!isGuestTraveler) {
          return false;
        }

        if (travelArrangerScope === ITravelArrangerScope.Company) {
          return true;
        }

        return !!_.intersection(travelArrangerCostCentersIDs, userCostCentersIDs).length;
      case ITravelArrangerUserTypes.All:
        if (travelArrangerScope === ITravelArrangerScope.Company) {
          return true;
        }

        return !!_.intersection(travelArrangerCostCentersIDs, userCostCentersIDs).length;
      default:
        return false;
    }
  };

  private getGuestTravelersActions(
    users: Partial<IUser>[],
    travelArranger: Partial<IUser>,
    travelArrangerRole?: RoleConfig,
  ) {
    return _.reduce(
      users,
      (acc, user) => {
        const userSpotnanaID = _.get(user, "integrationInfo.spotnana.externalID")!;
        // find user in travelArranger roles
        const travelArrangerUser = _.find(
          travelArrangerRole?.roleMetadata?.travelArrangerMetadata?.arrangerFor,
          (role) => role.userId === userSpotnanaID,
        );

        if (this.isUserGuestForGivenTravelArranger(user, travelArranger)) {
          if (!travelArrangerUser) {
            acc.usersToAdd.push({ userId: userSpotnanaID });
          }

          return acc;
        }

        if (travelArrangerUser) {
          acc.usersToDelete.push(userSpotnanaID);
        }

        return acc;
      },
      {
        usersToAdd: [] as { userId: string }[],
        usersToDelete: [] as string[],
      },
    );
  }

  async syncCreatedUser(spotnanaUserID: string, userObject: IUserEventData): Promise<void> {
    try {
      await this.syncTravelArrangersRolesByUsersCenterIDs({
        event: SyncTravelArrangersRolesEventENUM.UserCreated,
        createUserData: {
          centerUserID: userObject.ID!,
          spotnanaUserID,
          ignoreTAUpdate: false,
        },
      });

      if (_.intersection([RoleCode.TM, RoleCode.travelArranger], userObject.roles).length) {
        await this.updateTravelArrangerOrTravelManagerRoles(userObject, spotnanaUserID, false);
      }
    } catch (err) {
      this.ctx.logger.error("sync created user error: ", { error: err });
      throw CIDError.fromError(err);
    }
  }

  async syncUpdatedUser(userUpdates: IUserEventData, userObject: IUser): Promise<void> {
    try {
      const userID = userObject.integrationInfo?.spotnana?.externalID;

      const ignoreTAUpdate = userUpdates.changes?.includes("roles")
        ? userUpdates.roles?.includes(RoleCode.TM)
        : userObject.roles?.includes(RoleCode.TM);

      const isUpdateTravelArranger =
        _.includes(userUpdates.changes, "roles") ||
        (["travelArrangerOf", "travelArrangerOfInfo"].some((property) =>
          _.includes(userUpdates.changes, property),
        ) &&
          !ignoreTAUpdate);

      const isUpdatedGuestTraveler = _.includes(userUpdates.changes, "costCenters");

      if (isUpdatedGuestTraveler) {
        await this.syncTravelArrangersRolesByUsersCenterIDs({
          event: SyncTravelArrangersRolesEventENUM.UserUpdated,
          updateUserData: {
            centerUserID: userObject.ID,
            ignoreTAUpdate: !!ignoreTAUpdate,
          },
        });
      }

      if (isUpdateTravelArranger && userID) {
        const updatedUser = _.mergeWith(
          _.cloneDeep(userObject),
          _.cloneDeep(userUpdates),
          (obj, src) => {
            if (_.isArray(src) || _.isObject(src)) {
              return src;
            }
          },
        );
        await this.updateTravelArrangerOrTravelManagerRoles(updatedUser, userID, !!ignoreTAUpdate);
      }
    } catch (err) {
      this.ctx.logger.error("sync updated user error: ", { error: err });
      throw CIDError.fromError(err);
    }
  }

  async syncTravelArrangersRolesByUsersCenterIDs({
    event,
    createUserData,
    updateUserData,
    costCenterUpdateData,
  }: SyncTravelArrangersRolesByUsersCenterIDs): Promise<void> {
    if (!this.ctx.user.hasToggle("web.ui.travel.guestTraveler")) return;
    let guestTravelersIDs: string[];
    switch (event) {
      case SyncTravelArrangersRolesEventENUM.UserCreated:
        guestTravelersIDs = [createUserData?.centerUserID!];
        break;
      case SyncTravelArrangersRolesEventENUM.UserUpdated:
        guestTravelersIDs = [updateUserData?.centerUserID!];
        break;
      case SyncTravelArrangersRolesEventENUM.CostCenterUpdated:
        guestTravelersIDs = [
          ...(costCenterUpdateData?.affectedUsersIDs?.currentCostCentersUsersIDs ?? []),
          ...(costCenterUpdateData?.affectedUsersIDs?.deletedCostCentersUsersIDs ?? []),
        ];
        break;
      default:
        guestTravelersIDs = [];
        break;
    }

    if (guestTravelersIDs?.length) {
      try {
        let [guestTravelersToSync, orgTravelArrangers] = await Promise.all([
          Users.getBatchUsers_private(this.ctx, {
            userIDs: guestTravelersIDs,
            orgID: this.ctx.user.orgID,
            properties: ["roles", "integrationInfo", "costCenters"],
          }),
          Users.getAllInOrgPrivate(this.ctx, {
            archived: false,
            properties: ["roles", "integrationInfo", "travelArrangerOfInfo", "travelArrangerOf"],
            roles: "travelArranger",
          }),
        ]);

        // CostCenter service sends eventbus-costcenter-update-spenders for
        // User and Travel services in the same time.
        // User service fails to save users before Travel gets them.
        // We need to make sure that users costCenters is up-to-date.
        if (event === SyncTravelArrangersRolesEventENUM.CostCenterUpdated) {
          const costCenterID = costCenterUpdateData?.costCenterID;
          const currentCostCentersUsersIDs: string[] = _.get(
            costCenterUpdateData,
            "affectedUsersIDs.currentCostCentersUsersIDs",
            [],
          );
          guestTravelersToSync = guestTravelersToSync.map((user) => {
            const isUserInCostCenter = currentCostCentersUsersIDs.includes(user.ID);
            if (isUserInCostCenter) {
              return {
                ...user,
                costCenters: _.uniqBy([...user.costCenters!, { ID: costCenterID }], "ID"),
              };
            }

            return {
              ...user,
              costCenters: user.costCenters?.filter((costCenter) => costCenter.ID !== costCenterID),
            };
          }) as IUser[];
        }

        if (!guestTravelersToSync.length || !orgTravelArrangers.length) {
          this.ctx.logger.warn("Nothing to sync");
          return;
        }

        // get guestTravelers and travelArrangers who have and don't have spotnanaID
        const mappedTAsBySpotnanaIDPresence =
          this.getMappedUsersBySpotnanaIDPresence(orgTravelArrangers);
        const mappedGTsBySpotnanaIDPresence =
          this.getMappedUsersBySpotnanaIDPresence(guestTravelersToSync);

        // we need to warn if there are users who don't have spotnanaID
        if (mappedGTsBySpotnanaIDPresence?.withoutSpotnanaId?.length) {
          this.ctx.logger.error(
            `Users who will not be synced due to missing integrationInfo for orgID: ${this.ctx.user.orgID}`,
            _.map(mappedGTsBySpotnanaIDPresence.withoutSpotnanaId, ({ ID }) => ID),
          );
        }
        if (mappedTAsBySpotnanaIDPresence?.withoutSpotnanaId?.length) {
          this.ctx.logger.error(
            `Travel arrangers who will not be synced due to missing integrationInfo: ${this.ctx.user.orgID}`,
            _.map(mappedTAsBySpotnanaIDPresence.withoutSpotnanaId, ({ ID }) => ID),
          );
        }

        // If triggered by user create event the user object does not contain integrationInfo, yet
        // we need to add it manually
        if (event === SyncTravelArrangersRolesEventENUM.UserCreated) {
          // There is only one user (created one) in array and this user does not have SpotnanaId,
          // so we need to take this user from withoutSpotnanaId array
          // add integrationInfo object
          // put to withSpotnanaId array
          const user = mappedGTsBySpotnanaIDPresence.withoutSpotnanaId.find(
            ({ ID }) => ID === createUserData?.centerUserID,
          );
          if (user) {
            _.set(user, "integrationInfo.spotnana.externalID", createUserData?.spotnanaUserID);
            mappedGTsBySpotnanaIDPresence.withoutSpotnanaId =
              mappedGTsBySpotnanaIDPresence.withoutSpotnanaId.filter(({ ID }) => ID !== user.ID);
            mappedGTsBySpotnanaIDPresence.withSpotnanaId.push(user);
          } else {
            const user = mappedGTsBySpotnanaIDPresence.withSpotnanaId.find(
              ({ ID }) => ID === createUserData?.centerUserID,
            )!;
            _.set(user, "integrationInfo.spotnana.externalID", createUserData?.spotnanaUserID);
          }
        }

        if (
          mappedGTsBySpotnanaIDPresence.withSpotnanaId.length &&
          mappedTAsBySpotnanaIDPresence.withSpotnanaId.length
        ) {
          const travelArrangersSpotnanaRoles = await Promise.all(
            mappedTAsBySpotnanaIDPresence.withSpotnanaId.map((travelArranger) =>
              this.getUserRoleByID(_.get(travelArranger, "integrationInfo.spotnana.externalID")!),
            ),
          );

          const travelArrangersSpotnanaRolesToUpdate = travelArrangersSpotnanaRoles.reduce(
            (acc, roles, index) => {
              const rolesToUpdate: RolesConfig = { roles: [] };
              const isCompanyTravelArranger = (roles.roles ?? []).some(
                (role) => role.roleType === RoleConfigRoleTypeEnum.COMPANY_TRAVEL_ARRANGER,
              );

              if (isCompanyTravelArranger) {
                return acc;
              }

              const travelArrangerRole = roles.roles?.find(
                (role) => role.roleType === RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
              );

              const { usersToAdd, usersToDelete } = this.getGuestTravelersActions(
                mappedGTsBySpotnanaIDPresence.withSpotnanaId,
                mappedTAsBySpotnanaIDPresence.withSpotnanaId[index]!,
                travelArrangerRole,
              );

              if (!usersToAdd.length && !usersToDelete.length) {
                return acc;
              }

              if (travelArrangerRole) {
                rolesToUpdate.roles = _.get(roles, "roles", []).filter(
                  (role) => role.roleType !== RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
                );
                const oldArrangerFor: ComSpotnanaObtMasterModelsTravelerConfigForArranger[] = _.get(
                  travelArrangerRole,
                  "roleMetadata.travelArrangerMetadata.arrangerFor",
                  [],
                );
                const arrangerFor = oldArrangerFor.filter(
                  ({ userId }) => !usersToDelete?.includes(userId!),
                );
                arrangerFor.push(...usersToAdd);
                if (arrangerFor.length) {
                  _.set(
                    travelArrangerRole,
                    "roleMetadata.travelArrangerMetadata.arrangerFor",
                    _.uniqBy(arrangerFor, "userId"),
                  );
                  rolesToUpdate.roles.push(travelArrangerRole);
                }
              } else {
                const arrangerFor = [...usersToAdd];
                if (arrangerFor.length) {
                  rolesToUpdate.roles?.push({
                    roleType: RoleConfigRoleTypeEnum.TRAVEL_ARRANGER,
                    roleMetadata: {
                      travelArrangerMetadata: {
                        arrangerFor: _.uniqBy(arrangerFor, "userId"),
                      },
                    },
                  });
                }
              }
              acc.push({
                travelArrangerSpotnanaI: _.get(
                  mappedTAsBySpotnanaIDPresence.withSpotnanaId[index],
                  "integrationInfo.spotnana.externalID",
                )!,
                rolesToUpdate,
              });
              return acc;
            },
            [] as {
              rolesToUpdate: RolesConfig;
              travelArrangerSpotnanaI: string;
            }[],
          );

          await Promise.all(
            travelArrangersSpotnanaRolesToUpdate.map(
              ({ travelArrangerSpotnanaI, rolesToUpdate }) => {
                return this.updateUserRole(travelArrangerSpotnanaI, rolesToUpdate);
              },
            ),
          );
        } else {
          this.ctx.logger.warn("Nothing to sync");
          return;
        }

        return;
      } catch (e) {
        this.ctx.logger.error("Error while executing syncTravelArrangersRolesByUsersCenterIDs", e);
      }
    }
    this.ctx.logger.error("Guest travelers is not provided for sync");
  }

  private isGuest(user: Partial<IUser>): boolean {
    return user.roles?.includes(RoleCode.guestTraveler) ?? false;
  }

  async searchTraveler(
    email: string,
    name?: Name,
    includeInactive = false,
  ): Promise<SearchTravelerResponse> {
    const organizationID = this.org.partnerFields!.spotnana!.orgID;

    this.logger.verbose("search traveler in Spotnana", {
      email,
      name,
      organizationID,
      includeInactive,
    });
    const url = "v2/traveler/search";

    const body: Record<string, any> = {
      email,
      includeInactive,
    };
    if (name) {
      body.name = name;
    }
    if (organizationID) {
      body.organizationId = {
        id: organizationID,
      };
    }

    return this.callAPI("POST", url, body, null);
  }

  async listOrganizationTrips(afterDateTime?: string | Date | DateTime): Promise<OrgTripInfo[]> {
    const organizationID = this.org.partnerFields!.spotnana!.orgID;
    this.logger.verbose("list organization trips in Spotnana", {
      organizationID,
      afterDateTime,
    });
    // Typo in spotnana URL will be fixed soon
    // const url = 'v2/list-organization-trips';
    const url = "v2/list-organisation-trips";

    const body: ListOrganisationTripsRequest = {
      organizationId: { id: organizationID },
      pnrType: ListOrganisationTripsRequestPnrTypeEnum.ALL,
    };
    if (afterDateTime) {
      // make sure to strip off microseconds or spotnana won't validate
      body.updatedAt = { iso8601: Time.toISOString(afterDateTime, true) };
    }

    const response = await this.callAPI("POST", url, body, null);
    return response.trips || [];
  }

  async listTrips(userID: string): Promise<BasicTripInfo[]> {
    const organizationID = this.org.partnerFields!.spotnana!.orgID;
    this.logger.verbose("list traveler trips in Spotnana", {
      userID,
      organizationID,
    });
    const url = "v2/list-trips";

    const body: ListTripsRequest = {
      userOrgId: {
        // Only these 2 fields seem to be required
        userId: { id: userID },
        organizationId: { id: organizationID },
      },
    };

    return this.callAPI("POST", url, body, null);
  }

  async getTrip(tripID: string): Promise<TripDetailsResponse> {
    this.logger.verbose("get trip details Spotnana", { tripID });
    const url = `v2/trips/${tripID}/detail`;

    return this.callAPI("GET", url, null, null);
  }

  async getReceipt(tripID: string, pnrID: string): Promise<string> {
    const url = `v2/trips/${tripID}/pnrs/${pnrID}/download-invoice`;
    const response = await this.callAPI("POST", url, null, null);
    return response?.data || null;
  }

  async getSpotnanaOrganizationByID(orgID: string): Promise<Organization> {
    const url = `v2/companies/${orgID}`;

    return this.callAPI("GET", url, null, null);
  }

  async getSpotnanaFullOrganizationByID(
    orgID: string,
  ): Promise<ComSpotnanaProtoV1ObtProfileReadOrganizationResponse> {
    const url = "v1/organization/read";

    return this.callAPI(
      "POST",
      url,
      {
        organizationId: {
          id: orgID,
        },
      },
      null,
    );
  }

  async getOrganizationByID(orgID: string) {
    const orgResponse = await this.getSpotnanaOrganizationByID(orgID).catch((err) => {
      throw new CIDError("get spotnana organization by id error:" + err, {
        cause: err,
      });
    });
    const legalEntity = await this.getLegalEntity(
      this.org?.partnerFields?.spotnana?.orgID,
      this.org?.partnerFields?.spotnana?.legalEntityID,
    ).catch((err) => {
      throw new CIDError("get legalEntity for org by id error:" + err, {
        cause: err,
      });
    });
    const offices = await this.getOffices(this.org?.partnerFields?.spotnana?.orgID).catch((err) => {
      throw new CIDError("get offices for org error:" + err, { cause: err });
    });

    const spotnanaOrg: OrganizationResponse = {
      organizationNode: {
        organization: orgResponse,
        legalEntityNode: {
          legalEntity,
          offices,
        },
      },
    };

    return {
      ...this.org,
      partnerFields: {
        ...this.org?.partnerFields,
        spotnana: {
          ...this.org?.partnerFields?.spotnana,
          ...spotnanaOrg,
        } as unknown as ISpotnanaFields,
      },
    };
  }

  async processOrg(isSpotnanaDefaultApproverEnabled: boolean): Promise<SpotnanaProcessOrgResponse> {
    if (this.org.partnerFields?.spotnana?.spotnanaData?.linkedToExistingOrg) {
      const spotnanaOrgID = this.org.partnerFields?.spotnana?.orgID;
      const receivedLegalEntityID = this.org.partnerFields?.spotnana?.spotnanaData?.legalEntityID;

      //$.organizationNode.organization.employeeCount
      const { organizationNode: spotnanaOrg } =
        await this.getSpotnanaFullOrganizationByID(spotnanaOrgID);
      if (!spotnanaOrg) {
        throw new CIDError(`Organization with ID ${spotnanaOrgID} does not exist in spotnana`);
      }

      let legalEntity: CreateResponse;
      const legalEntities = spotnanaOrg.legalEntityNodes;
      // The org that is being migrated must have an office at this point
      let offices: ComSpotnanaProtoV1ObtCommonOffice[] = [];
      if (legalEntities && legalEntities.length !== 0 && receivedLegalEntityID) {
        const [spotnanaLegalEntity] = legalEntities;
        legalEntity = {
          id: receivedLegalEntityID,
        };
        if (!spotnanaLegalEntity?.offices || spotnanaLegalEntity.offices.length === 0) {
          throw new CIDError(
            `Spotnana org ID ${spotnanaOrgID} that is being migrated must have an office, but it doesn't have one`,
          );
        }
        offices = spotnanaLegalEntity?.offices ?? [];
      } else {
        legalEntity = await this.processLegalEntity({
          ...this.org,
          partnerFields: {
            ...this.org.partnerFields,
            spotnana: {
              ...this.org.partnerFields.spotnana,
              spotnanaData: {
                ...this.org.partnerFields.spotnana.spotnanaData,
                orgName: this.org.name,
              },
            },
          },
        });
        const office = await this.processOrgOffice({
          ...this.org,
          partnerFields: {
            spotnana: {
              ...this.org.partnerFields?.spotnana,
              orgID: spotnanaOrgID,
              legalEntityID: legalEntity?.id,
              name: this.org.partnerFields?.spotnana?.name,
              label: this.org.partnerFields?.spotnana?.label,
              spotnanaData: {
                ...this.org.partnerFields?.spotnana?.spotnanaData,
                orgID: spotnanaOrgID,
                legalEntityID: legalEntity?.id,
                orgName: this.org.name,
              },
            },
          },
        });
        offices = [{ id: { id: office.id } }] as ComSpotnanaProtoV1ObtCommonOffice[];
      }

      return {
        data: {
          partnerFields: {
            spotnana: {
              name: this.org?.partnerFields?.spotnana?.name,
              orgID: this.org?.partnerFields?.spotnana?.orgID,
              legalEntityID: legalEntity?.id,
              officeID: offices[0]!.id!.id!,
              spotnanaData: null,
            },
          },
        },
        employeeCount: spotnanaOrg.organization?.employeeCount ?? 0,
        tmcOrgId: this.org.partnerFields?.spotnana?.orgID,
      };
    } else {
      const data: OrganizationCreate = {
        name: this.org?.partnerFields?.spotnana?.spotnanaData?.orgName,
        emailDomains: this.org?.partnerFields?.spotnana?.spotnanaData?.emailDomains?.length
          ? this.org?.partnerFields?.spotnana?.spotnanaData?.emailDomains
          : [],
        employeeCount: this.org?.partnerFields?.spotnana?.spotnanaData?.employeeCount,
        billingCurrency: this.org?.currencyCode,
        emergencyContactInfos: this.org?.partnerFields?.spotnana?.spotnanaData?.emergencyContacts
          ?.length
          ? this.mapEmergencyContacts(
              this.org?.partnerFields?.spotnana?.spotnanaData?.emergencyContacts,
              this.org,
            )
          : [],
        phoneNumbers: this.org.shippingAddress?.phone
          ? [this.mapPhoneNumber(this.org.shippingAddress?.phone)]
          : [],
      };

      const spotnanaOrganization = await this.createOrganization(data).catch((err) => {
        throw new CIDError("Error creating TMC org", { cause: err });
      });

      const legalEntity = await this.processLegalEntity({
        ...this.org,
        partnerFields: {
          spotnana: {
            ...this.org.partnerFields?.spotnana,
            orgID: spotnanaOrganization?.id as unknown as string,
            legalEntityID: this.org.partnerFields?.spotnana?.spotnanaData?.legalEntityID!,
            name: this.org.partnerFields?.spotnana?.name!,
            label: this.org.partnerFields?.spotnana?.label!,
            spotnanaData: {
              ...this.org.partnerFields?.spotnana?.spotnanaData,
              orgID: spotnanaOrganization?.id as unknown as string,
            },
          },
        },
      });

      const office = await this.processOrgOffice({
        ...this.org,
        partnerFields: {
          spotnana: {
            ...this.org.partnerFields?.spotnana,
            orgID: spotnanaOrganization?.id,
            legalEntityID: legalEntity?.id,
            name: this.org.partnerFields?.spotnana?.name!,
            label: this.org.partnerFields?.spotnana?.label!,
            spotnanaData: {
              ...this.org.partnerFields?.spotnana?.spotnanaData,
              orgID: spotnanaOrganization?.id,
              legalEntityID: legalEntity?.id,
            },
          },
        },
      });

      if (isSpotnanaDefaultApproverEnabled) {
        try {
          await this.processPolicies(spotnanaOrganization?.id);
        } catch (err) {
          this.ctx.logger.error("Failed to process spotnana policies", err);
        }
      }

      return {
        data: {
          partnerFields: {
            spotnana: {
              name: this.org?.partnerFields?.spotnana?.name,
              orgID: spotnanaOrganization?.id,
              legalEntityID: legalEntity?.id,
              officeID: office.id,
              spotnanaData: null,
            },
          },
        },
        employeeCount: 0,
        tmcOrgId: spotnanaOrganization?.id,
      };
    }
  }

  async updateOrganization(org: IOrganization) {
    if (!this.org?.partnerFields?.spotnana?.orgID) {
      throw new CIDError("Spotnana orgID can not be empty");
    }
    const orgWithSpotnanaData: Organization = await this.getSpotnanaOrganizationByID(
      this.org.partnerFields?.spotnana?.orgID,
    );

    if (!orgWithSpotnanaData) {
      throw new CIDError(
        `Organization with ID ${this.org.partnerFields?.spotnana?.orgID} does not exist in spotnana`,
      );
    }
    if (_.isEmpty(this.org.partnerFields?.spotnana?.officeID)) {
      const orgOffices = await this.getOffices(this.org.partnerFields?.spotnana?.orgID);
      const officeID = _.get(orgOffices[0], "id.id", null);
      _.set(this.org, "partnerFields.spotnana.officeID", officeID);
    }

    const updateRequests = this.findChangesInOrg(orgWithSpotnanaData);

    try {
      if (updateRequests?.length) {
        await Promise.all(updateRequests);
      }
    } catch (err) {
      this.ctx.logger.error(`Error updating org ${org.ID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
    }
    return {
      data: {
        partnerFields: {
          spotnana: {
            name: this.org?.partnerFields?.spotnana?.name,
            orgID: this.org?.partnerFields?.spotnana?.orgID,
            legalEntityID: this.org?.partnerFields?.spotnana?.legalEntityID,
            officeID: this.org?.partnerFields?.spotnana?.officeID,
            spotnanaData: null,
          },
        },
      },
      tmcOrgId: this.org.partnerFields?.spotnana?.orgID,
    };
  }

  findChangesInOrg(spotnanaOrg: Organization) {
    this.ctx.logger.verbose("spotnana org", spotnanaOrg);
    const requests: Promise<any>[] = [];

    // verify ID hasn't changed
    if (spotnanaOrg?.id?.id !== this.org?.partnerFields?.spotnana?.orgID) {
      throw new CIDError("illegal update");
    }

    let updates = {
      name: this.org?.partnerFields?.spotnana?.spotnanaData?.orgName || "",
      emailDomains: this.org?.partnerFields?.spotnana?.spotnanaData?.emailDomains?.length
        ? this.org?.partnerFields?.spotnana?.spotnanaData?.emailDomains
        : [],
      billingCurrency: this.org?.currencyCode,
      emergencyContactInfos: this.org?.partnerFields?.spotnana?.spotnanaData?.emergencyContacts
        ?.length
        ? this.mapEmergencyContacts(
            this.org?.partnerFields?.spotnana?.spotnanaData?.emergencyContacts,
            this.org,
          )
        : [],
      phoneNumbers: this.org.shippingAddress?.phone
        ? [this.mapPhoneNumber(this.org.shippingAddress?.phone)]
        : [],
    };

    // update is a PUT, we should send everything we know
    updates = { ...spotnanaOrg, ...updates };

    requests.push(
      this.updateSpotnanaOrganization(updates),
      this.updateLegalEntity({
        legalEntity: {
          billingCurrency: this.org?.currencyCode,
          ein: this.org.shippingAddress?.taxID || null,
          name: this.org?.name,
          address: {
            addressLines: [
              this.org.shippingAddress?.address1,
              this.org.shippingAddress?.address2,
            ].filter(Boolean),
            locality: this.org.shippingAddress?.city,
            isDefault: true,
            postalCode: this.org.shippingAddress?.postalCode,
            regionCode: getCorrectRegionCode(this.org.shippingAddress?.country),
            regionName: this.org.shippingAddress?.city,
            administrativeArea: this.org.shippingAddress?.state,
            revision: 0,
            timezone: this.org.timeZone,
          },
        },
        orgID: this.org?.partnerFields?.spotnana?.orgID,
        legalEntityID: this.org?.partnerFields?.spotnana?.legalEntityID,
      }),
      this.updateOffice({
        orgID: this.org?.partnerFields?.spotnana?.orgID,
        legalEntityID: this.org?.partnerFields?.spotnana?.legalEntityID,
        officeID: this.org.partnerFields?.spotnana?.officeID,
        office: {
          address: {
            addressLines: [
              this.org?.shippingAddress?.address,
              this.org?.shippingAddress?.address2,
            ].filter(Boolean) as string[],
            locality: this.org?.shippingAddress?.city,
            recipients: [],
            isDefault: true,
            postalCode: this.org?.shippingAddress?.postalCode,
            regionCode: getCorrectRegionCode(this.org?.shippingAddress?.country),
            regionName: this.org?.shippingAddress?.city,
            administrativeArea: this.org?.shippingAddress?.state,
            revision: 0,
            timezone: this.org?.timeZone,
          },
          name: this.org?.name,
          id: this.org.partnerFields?.spotnana?.officeID,
        },
      }),
    );

    return requests;
  }

  async createOrganization(organization: OrganizationCreate): Promise<CreateResponse> {
    const url = "v2/companies";

    const body: OrganizationCreate = {
      name: organization.name,
      emailDomains: organization.emailDomains || [],
      employeeCount: organization.employeeCount,
      billingCurrency: organization.billingCurrency,
      phoneNumbers: organization.phoneNumbers,
      emergencyContactInfos: organization.emergencyContactInfos,
      companyRoles: ["ORG"],
    };

    if (body.emailDomains?.length === 0) {
      delete body.emailDomains;
    } else if (body.emailDomains?.length === 1 && _.isEmpty(body.emailDomains[0])) {
      delete body.emailDomains;
    }

    return this.callAPI("POST", url, body, null);
  }

  async updateSpotnanaOrganization(data: any) {
    const url = `v2/companies/${data?.id?.id}`;

    return this.callAPI("PUT", url, data, null);
  }

  async updateLegalEntity(data: any): Promise<void> {
    const url = `v2/companies/${data?.orgID}/legal-entities/${data?.legalEntityID}`;

    return this.callAPI("PUT", url, data.legalEntity, null);
  }

  async createLegalEntity(
    legalEntity: LegalEntityCreate,
    orgID: string | undefined,
  ): Promise<CreateResponse> {
    const url = `v2/companies/${orgID}/legal-entities`;

    return this.callAPI("POST", url, legalEntity, null);
  }

  async getLegalEntity(
    orgID: string | undefined,
    legalEntityID: string | undefined,
  ): Promise<LegalEntity> {
    const url = `v2/companies/${orgID}/legal-entities/${legalEntityID}`;

    return this.callAPI("GET", url, null, null);
  }

  async getLegalEntities(orgID: string): Promise<LegalEntitiesResponse> {
    const url = `v2/companies/${orgID}/legal-entities`;

    return this.callAPI("GET", url, null, null);
  }

  async createOffice(
    orgID: string,
    legalEntityID: string,
    office: CreateOfficeRequest,
  ): Promise<CreateResponse> {
    const url = `v2/companies/${orgID}/legal-entities/${legalEntityID}/offices`;

    return this.callAPI("POST", url, office, null);
  }

  async updateOffice({
    orgID,
    legalEntityID,
    officeID,
    office,
  }: {
    office: OfficeV2;
    legalEntityID?: string;
    officeID?: string;
    orgID?: string;
  }): Promise<void> {
    const url = `v2/companies/${orgID}/legal-entities/${legalEntityID}/offices/${officeID}`;
    return this.callAPI("PUT", url, office, null);
  }

  async deleteOffice(orgID: string, legalEntityID: string, officeID: string): Promise<void> {
    const url = `v2/companies/${orgID}/legal-entities/${legalEntityID}/offices/${officeID}`;
    return this.callAPI("DELETE", url, null, null);
  }

  async getLegalEntityOffices(
    orgID: string,
    legalEntityID: string,
  ): Promise<ComSpotnanaObtMasterModelsArrayOfReference> {
    const url = `v2/companies/${orgID}/legal-entities/${legalEntityID}/offices`;
    return this.callAPI("GET", url, null, null);
  }

  async getOffices(orgID: string | undefined): Promise<Office[]> {
    const url = `v2/company/${orgID}/list-office`;

    const officesRes = await this.callAPI("GET", url, null, null);

    return _.get(officesRes, "offices", []);
  }

  async getPolicies(spotnanaOrgID: string): Promise<Reference[]> {
    const url = `v2/companies/${spotnanaOrgID}/policies`;
    const policiesResponse = (await this.callAPI(
      "GET",
      url,
      null,
      null,
    )) as ComSpotnanaObtMasterModelsArrayOfReference;

    return policiesResponse.elements ?? [];
  }

  async getPolicyDetails(spotnanaOrgID: string, policyID: string): Promise<Policy> {
    const url = `v2/companies/${spotnanaOrgID}/policies/${policyID}`;

    return (await this.callAPI("GET", url, null, null)) as Policy;
  }

  async getUserPolicies(
    spotnanaUserID: string,
  ): Promise<ComSpotnanaObtMasterModelsPolicyBasicInfo[]> {
    const url = `v2/users/${spotnanaUserID}/applicable-policies`;
    const policiesResponse = (await this.callAPI("GET", url, null, null)) as UserApplicablePolicies;

    return policiesResponse.policies ?? [];
  }

  async upsertUserToPolicy(
    spotnanaOrgID: string,
    spotnanaUserID: string,
    policyID: string,
  ): Promise<void> {
    const policy = await this.getPolicyDetails(spotnanaOrgID, policyID);
    if (policy.type === PolicyTypeEnum.DEFAULT) {
      this.ctx.logger.warn(`Cannot upsert user to default policy ${policyID}. Will not update.`);

      return;
    }

    const policyUserIDs = new Set(
      policy.userGroups.flatMap((group) => group.userIds?.map((user) => user.id) ?? []),
    );

    if (policyUserIDs.has(spotnanaUserID)) {
      this.ctx.logger.warn(
        `User ${spotnanaUserID} is already in policy ${policyID}. Will not update.`,
      );

      return;
    }

    const firstGroup = _.head(policy.userGroups) ?? {};
    const firstGroupUserIDs = firstGroup.userIds ?? [];
    const updatedFirstGroup: UserGroup = {
      ...firstGroup,
      userIds: [
        ...firstGroupUserIDs,
        {
          id: spotnanaUserID,
        },
      ],
    };

    const updatedGroups: UserGroup[] = [updatedFirstGroup, ..._.drop(policy.userGroups)];

    const updatedPolicy: Policy = {
      ...policy,
      userGroups: updatedGroups,
    };

    const url = `v2/companies/${spotnanaOrgID}/policies/${policyID}`;
    await this.callAPI("PUT", url, updatedPolicy, null);
  }

  async removeUserFromPolicy(
    spotnanaOrgID: string,
    spotnanaUserID: string,
    policyID: string,
  ): Promise<void> {
    const policy = await this.getPolicyDetails(spotnanaOrgID, policyID);
    if (policy.type === PolicyTypeEnum.DEFAULT) {
      this.ctx.logger.warn(
        `Cannot remove user from default policy ${policy.id}. Assign user to another policy to get rid of the default policy. Will not update.`,
      );

      return;
    }

    const userIDsByGroupIndex = new Map(
      policy.userGroups.flatMap(
        (group, groupIndex) => group.userIds?.map((user) => [user.id, groupIndex]) ?? [],
      ),
    );

    const groupIndexForUpdate = userIDsByGroupIndex.get(spotnanaUserID);
    if (_.isNil(groupIndexForUpdate)) {
      this.ctx.logger.warn(`User ${spotnanaUserID} is not in policy ${policyID}. Will not update.`);

      return;
    }

    const groupForUpdate = policy.userGroups[groupIndexForUpdate];
    if (groupForUpdate?.userIds?.length === 1) {
      throw new CIDError("Cannot remove last user from policy", {
        details: { policyID },
      });
    }

    const updatedGroups: UserGroup[] = policy.userGroups.map((group, index) =>
      index === groupIndexForUpdate
        ? {
            ...group,
            userIds: group.userIds?.filter((user) => user.id !== spotnanaUserID),
          }
        : group,
    );

    const updatedPolicy: Policy = {
      ...policy,
      userGroups: updatedGroups,
    };

    const url = `v2/companies/${spotnanaOrgID}/policies/${policyID}`;
    await this.callAPI("PUT", url, updatedPolicy, null);
  }

  async processLegalEntity(input: IOrganization): Promise<CreateResponse> {
    const data: any = {
      billingCurrency: input?.currencyCode,
      ein: input.shippingAddress?.taxID || null,
      employeeCount: input?.partnerFields?.spotnana?.spotnanaData?.employeeCount,
      name: input?.partnerFields?.spotnana?.spotnanaData?.orgName,
      address: {
        addressLines: [input.shippingAddress?.address1, input.shippingAddress?.address2].filter(
          (item) => !_.isEmpty(item),
        ),
        locality: input.shippingAddress?.city,
        isDefault: true,
        postalCode: input.shippingAddress?.postalCode,
        regionCode: getCorrectRegionCode(input.shippingAddress?.country),
        regionName: input.shippingAddress?.city,
        administrativeArea: input.shippingAddress?.state,
        revision: 0,
        timezone: input.timeZone,
      },
    };
    if (input.shippingAddress?.phone && input.shippingAddress?.phone?.length === 11) {
      data.phoneNumbers = [this.mapPhoneNumber(input.shippingAddress?.phone)];
    }

    return await this.createLegalEntity(
      data,
      input?.partnerFields?.spotnana?.spotnanaData?.orgID,
    ).catch((err) => {
      const errMessage = `Error creating legal entity for TMC orgID: ${input?.partnerFields?.spotnana?.spotnanaData?.orgID}`;
      throw new CIDError(errMessage, { cause: err });
    });
  }

  async processOrgOffice(input: IOrganization) {
    const data: CreateOfficeRequest = {
      address: {
        addressLines: [input.shippingAddress?.address, input.shippingAddress?.address2].filter(
          Boolean,
        ) as string[],
        locality: input.shippingAddress?.city,
        recipients: [],
        isDefault: true,
        postalCode: input.shippingAddress?.postalCode,
        regionCode: getCorrectRegionCode(input.shippingAddress?.country),
        regionName: input.shippingAddress?.city,
        administrativeArea: input.shippingAddress?.state,
        revision: 0,
        timezone: input.timeZone,
      },
      name: input?.partnerFields?.spotnana?.spotnanaData?.orgName,
    };

    const orgID = input?.partnerFields?.spotnana?.spotnanaData?.orgID as unknown as string;
    const legalEntityID = input?.partnerFields?.spotnana?.spotnanaData
      ?.legalEntityID as unknown as string;
    return await this.createOffice(orgID, legalEntityID, data).catch((err) => {
      const errMessage = `Error creating office for TMC orgID: ${input?.partnerFields?.spotnana?.spotnanaData?.orgID}`;
      throw new CIDError(errMessage, { cause: err });
    });
  }

  async processPolicies(spotnanaOrgId: string): Promise<void> {
    const policies = await this.getPolicies(spotnanaOrgId);
    const defaultPolicy = policies.find((pol) => pol.name === "DEFAULT");

    if (defaultPolicy) {
      const defaultPolicyDetails = await this.getPolicyDetails(spotnanaOrgId, defaultPolicy.id);

      if (defaultPolicyDetails.inPolicyApprovalInfo) {
        defaultPolicyDetails.inPolicyApprovalInfo.isManagerApprover = true;
      }

      if (defaultPolicyDetails.outOfPolicyApprovalInfo) {
        defaultPolicyDetails.outOfPolicyApprovalInfo.isManagerApprover = true;
      }

      const url = `v2/companies/${spotnanaOrgId}/policies/${defaultPolicyDetails.id}`;
      await this.callAPI("PUT", url, defaultPolicyDetails, null);
    }
  }

  mapEmergencyContacts(
    emergencyContacts: {
      designation: string;
      email: string;
      firstName: string;
      lastName: string;
      middleName: string;
      phone: string;
    }[],
    input: IOrganization,
  ): EmergencyContactInfo[] {
    return emergencyContacts.map((item) => ({
      address: {
        addressLines: [input.shippingAddress.address1, input.shippingAddress.address2!].filter(
          Boolean,
        ),
        locality: input.shippingAddress.city,
        recipients: [],
        isDefault: true,
        postalCode: input.shippingAddress.postalCode,
        regionCode: getCorrectRegionCode(input.shippingAddress.country),
        regionName: input.shippingAddress.city,
        administrativeArea: input.shippingAddress.state,
        revision: 0,
        timezone: input.timeZone,
      },
      designation: item.designation,
      email: item.email,
      name: {
        given: item.firstName,
        family1: item.lastName,
        middle: item.middleName,
      },
      phoneNumber: this.mapPhoneNumber(item.phone),
    }));
  }

  mapPhoneNumber(phone: string): PhoneNumber {
    return {
      countryCode: Number(phone?.[0]),
      countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
      extension: "",
      italianLeadingZero: false,
      nationalNumber: 0,
      numberOfLeadingZeros: 0,
      preferredDomesticCarrierCode: "",
      rawInput: phone?.length ? phone.slice(1) : phone,
      isoCountryCode: "US",
      type: PhoneNumberTypeEnum.MOBILE,
    };
  }

  getPersona(user: IUserEventData | IUser): UserCreateRequestPersonaEnum {
    let persona = "";
    if ("spotnanaPersonaType" in user) {
      persona = user.spotnanaPersonaType!;
    } else if (user.integrationInfo?.spotnana?.persona) {
      ({ persona } = user.integrationInfo.spotnana);
    }

    switch (persona?.toLowerCase()) {
      case "unknown_persona":
        return UserCreateRequestPersonaEnum.UNKNOWN_PERSONA;
      case "guest":
        return UserCreateRequestPersonaEnum.GUEST;
      case "employee":
        return UserCreateRequestPersonaEnum.EMPLOYEE;
      case "relative":
        return UserCreateRequestPersonaEnum.RELATIVE;
      case "personal":
        return UserCreateRequestPersonaEnum.PERSONAL;
      case "adhoc":
        return UserCreateRequestPersonaEnum.ADHOC;
      default:
        return UserCreateRequestPersonaEnum.EMPLOYEE;
    }
  }

  async getAllCostCenters(
    spotnanaOrgID: string,
  ): Promise<ComSpotnanaObtMasterModelsArrayOfReference> {
    const url = `v2/companies/${spotnanaOrgID}/cost-centers`;
    return await this.callAPI("GET", url, null, null);
  }

  async createCostCenter(
    spotnanaOrgID: string,
    costCenter: CreateCostCenterRequest,
  ): Promise<Reference> {
    const url = `v2/companies/${spotnanaOrgID}/cost-centers`;
    return await this.callAPI("POST", url, costCenter, null);
  }

  async renameCostCenter(spotnanaOrgID: string, costCenter: CostCenter): Promise<void> {
    const url = `v2/companies/${spotnanaOrgID}/cost-centers/${costCenter.id.id}`;
    return await this.callAPI("PUT", url, costCenter, null);
  }

  async deleteCostCenter(spotnanaOrgID: string, costCenterId: string): Promise<void> {
    const url = `v2/companies/${spotnanaOrgID}/cost-centers/${costCenterId}`;
    return await this.callAPI("DELETE", url, null, null);
  }

  async getUserByEmail(spotnanaOrgID: string, email: string) {
    const url = `v2/users?companyId=${encodeURIComponent(spotnanaOrgID)}&email=${encodeURIComponent(
      email,
    )}&includeInactive=false`;
    const results = await this.callAPI("GET", url, null, null);

    if (!results.length)
      throw new CIDError("no users found by email", {
        cause: `email search found no matching users: ${email}`,
      });

    if (results.length > 1)
      throw new CIDError("more than one user found by email", {
        cause: `email search found no matching users: ${email}`,
      });

    return results.elements[0];
  }
}
