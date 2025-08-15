import { RoleCode } from "@core/access-checker";
import type { Role } from "@core/entitlements-sdk";

import type { TravelArrangerOfInfo, TravelArrangerUserType, UserType } from "../../../common/types";
import FEATURE_FLAG from "../../../utils/featureFlags";
import type {
  ComplexTravelArrangerConfiguration,
  EntitlementsConfiguration,
  SubmitValues,
  TravelArrangerCanBookForUsersOfKind,
  TravelArrangerConfiguration,
} from "./types";

export const SPENDER_ROLE = {
  ID: RoleCode.SP,
  name: "Spender",
  isCustom: false,
};

export const shouldShowRoleInSelect = (role: Role) =>
  !(
    [
      RoleCode.CZ,
      RoleCode.EA,
      RoleCode.expenseDelegate,
      RoleCode.guestTraveler,
      RoleCode.insightsViewer,
      RoleCode.travelArranger,
      RoleCode.TM,
      RoleCode.traveler,
    ] as string[]
  ).includes(role.ID);

const initiateEntitlementsConfiguration = (user?: UserType) => {
  const configuration: EntitlementsConfiguration = {
    generalRoleSelect: {
      assignedRoles: new Map(),
    },
    insights: [],
    travel: { kind: "unspecified" },
    delegateOf: [],
    // Start with all roles hidden
    hiddenRoleIDs: new Set(user?.roles ?? []),
    errors: new Map(),
  };

  return configuration;
};

export const mapCanBookForUsersOfKind = (
  usersKind?: TravelArrangerUserType,
): TravelArrangerCanBookForUsersOfKind | undefined => {
  switch (usersKind) {
    case "allUsers":
      return "all";
    case "employees":
      return "employees";
    case "guestTravelers":
      return "guest-travelers";
    default:
      return undefined;
  }
};

export const mapUserType = (
  usersOfKind: TravelArrangerCanBookForUsersOfKind,
): TravelArrangerUserType | undefined => {
  switch (usersOfKind) {
    case "all":
      return "allUsers";
    case "employees":
      return "employees";
    case "guest-travelers":
      return "guestTravelers";
    default:
      return undefined;
  }
};

const parseTravelArrangerConfiguration = (
  configuration: EntitlementsConfiguration,
  featureFlags: Set<string>,
  user?: UserType,
): TravelArrangerConfiguration | undefined => {
  if (!configuration.hiddenRoleIDs.has(RoleCode.travelArranger)) {
    return undefined;
  }

  if (!featureFlags.has(FEATURE_FLAG.TRAVEL_GUEST_TRAVELER)) {
    return {
      kind: "legacy-arranger",
      canBookFor:
        user?.travelArrangerOf?.map((traveler) => ({
          ID: traveler.ID,
          name: `${traveler.firstName} ${traveler.lastName}`,
        })) ?? [],
    };
  }

  if (user?.travelArrangerOfInfo?.userType === "selectedUsers") {
    return {
      kind: "arranger",
      bookingConfiguration: {
        kind: "specified",
        forUsers:
          user.travelArrangerOfInfo?.users?.map((traveler) => ({
            ID: traveler.ID,
            name: `${traveler.firstName} ${traveler.lastName}`,
          })) ?? [],
      },
    };
  }

  const canBookForUsersOfKind = mapCanBookForUsersOfKind(user?.travelArrangerOfInfo?.userType);
  if (!canBookForUsersOfKind) {
    return undefined;
  }

  if (user?.travelArrangerOfInfo?.scope === "company") {
    return {
      kind: "arranger",
      bookingConfiguration: {
        kind: "scoped",
        scope: "entire-company",
        forUsers: canBookForUsersOfKind,
      },
    };
  }

  return {
    kind: "arranger",
    bookingConfiguration: {
      kind: "scoped",
      scope: user?.travelArrangerOfInfo?.costCenters ?? [],
      forUsers: canBookForUsersOfKind,
    },
  };
};

const parseTravelConfiguration = (
  configuration: EntitlementsConfiguration,
  featureFlags: Set<string>,
  user?: UserType,
) => {
  const updatedConfiguration = { ...configuration };

  // Guest Traveler role is managed outside of Entitlements Configuration on form submission
  updatedConfiguration.hiddenRoleIDs.delete(RoleCode.guestTraveler);

  // Having configuration indicates that the user has one of these Travel Roles.
  // When Creating/Updating a user, we will compute that the user has one of these roles based on the configuration.
  const clearAssignedTravelRoles = () => {
    updatedConfiguration.hiddenRoleIDs.delete(RoleCode.TM);
    updatedConfiguration.hiddenRoleIDs.delete(RoleCode.travelArranger);
    updatedConfiguration.hiddenRoleIDs.delete(RoleCode.traveler);
  };

  if (!user || !featureFlags.has(FEATURE_FLAG.USER_TRAVEL)) {
    return updatedConfiguration;
  }

  if (updatedConfiguration.hiddenRoleIDs.has(RoleCode.TM)) {
    updatedConfiguration.travel = { kind: "manager" };

    clearAssignedTravelRoles();

    return updatedConfiguration;
  }

  const travelArrangerConfiguration = parseTravelArrangerConfiguration(
    updatedConfiguration,
    featureFlags,
    user,
  );

  if (travelArrangerConfiguration) {
    updatedConfiguration.travel = travelArrangerConfiguration;

    clearAssignedTravelRoles();

    return updatedConfiguration;
  }

  if (updatedConfiguration.hiddenRoleIDs.has(RoleCode.traveler)) {
    updatedConfiguration.travel = { kind: "traveler" };

    clearAssignedTravelRoles();

    return updatedConfiguration;
  }

  return updatedConfiguration;
};

const parseInsightsConfiguration = (configuration: EntitlementsConfiguration, user?: UserType) => {
  const updatedConfiguration = { ...configuration };

  updatedConfiguration.insights =
    user?.insightsViewerOf?.costCenters?.map((costCenter) => ({
      ID: costCenter.ID,
      name: costCenter.name,
    })) ?? [];

  updatedConfiguration.hiddenRoleIDs.delete(RoleCode.insightsViewer);

  return updatedConfiguration;
};

const parseDelegateOfConfiguration = (
  configuration: EntitlementsConfiguration,
  user?: UserType,
) => {
  const updatedConfiguration = { ...configuration };

  updatedConfiguration.delegateOf =
    user?.delegateOf?.map((delegate) => ({
      ID: delegate.ID,
      name: `${delegate.firstName} ${delegate.lastName}`,
    })) ?? [];

  updatedConfiguration.hiddenRoleIDs.delete(RoleCode.expenseDelegate);

  return updatedConfiguration;
};

const parseGeneralRoleSelectConfiguration = (
  configuration: EntitlementsConfiguration,
  userRoles: Role[],
) => {
  const updatedConfiguration = { ...configuration };

  // Embed spender role because backend does not return Spender when fetching user's roles separately
  updatedConfiguration.generalRoleSelect.assignedRoles.set(SPENDER_ROLE.ID, SPENDER_ROLE.name);
  configuration.hiddenRoleIDs.delete(SPENDER_ROLE.ID);

  userRoles.forEach((role) => {
    if (!shouldShowRoleInSelect(role)) {
      return;
    }

    updatedConfiguration.hiddenRoleIDs.delete(role.ID);
    updatedConfiguration.generalRoleSelect.assignedRoles.set(role.ID, role.name);
  });

  return updatedConfiguration;
};

export const parseEntitlementsConfiguration = (
  userRoles: Role[],
  featureFlags: Set<string>,
  user?: UserType,
): EntitlementsConfiguration => {
  let configuration = initiateEntitlementsConfiguration(user);
  configuration = parseTravelConfiguration(configuration, featureFlags, user);
  configuration = parseInsightsConfiguration(configuration, user);
  configuration = parseDelegateOfConfiguration(configuration, user);
  configuration = parseGeneralRoleSelectConfiguration(configuration, userRoles);

  return configuration;
};

export const getUserRoles = (
  userKind: "guest" | "employee",
  configuration?: EntitlementsConfiguration,
) => {
  const rolesSet = new Set<string>([RoleCode.SP]);

  if (userKind === "guest") {
    rolesSet.add(RoleCode.guestTraveler);
  }

  if (!configuration) {
    return [...rolesSet];
  }

  configuration.generalRoleSelect.assignedRoles.forEach((_roleName, roleID) => {
    rolesSet.add(roleID);
  });

  configuration.hiddenRoleIDs.forEach((roleID) => {
    rolesSet.add(roleID);
  });

  if (configuration.delegateOf.length > 0) {
    rolesSet.add(RoleCode.expenseDelegate);
  }

  if (configuration.insights.length > 0) {
    rolesSet.add(RoleCode.insightsViewer);
  }

  if (configuration.travel.kind === "traveler") {
    rolesSet.add(RoleCode.traveler);
  }

  if (configuration.travel.kind === "manager") {
    rolesSet.add(RoleCode.TM);
    rolesSet.add(RoleCode.traveler);
  }

  if (configuration.travel.kind === "arranger" || configuration.travel.kind === "legacy-arranger") {
    rolesSet.add(RoleCode.travelArranger);
    rolesSet.add(RoleCode.traveler);
  }

  return [...rolesSet];
};

export const mapTravelArrangerOfInfo = (
  value: ComplexTravelArrangerConfiguration,
): TravelArrangerOfInfo | undefined => {
  if (value.bookingConfiguration.kind === "specified") {
    return {
      users: value.bookingConfiguration.forUsers.map((user) => ({ ID: user.ID })),
      userType: "selectedUsers",
    };
  }

  const userType = mapUserType(value.bookingConfiguration.forUsers);
  if (!userType) {
    return undefined;
  }

  if (value.bookingConfiguration.scope === "entire-company") {
    return {
      scope: "company",
      userType,
    };
  }

  return {
    costCenters: value.bookingConfiguration.scope,
    scope: "costCenters",
    userType,
  };
};

export const getSubmitValuesFromEntitlements = (
  userKind: "guest" | "employee",
  entitlements: EntitlementsConfiguration,
): SubmitValues => {
  const userRoles = getUserRoles(userKind, entitlements);

  let delegateOf: string[] | undefined;
  if (entitlements?.delegateOf.length > 0) {
    delegateOf = entitlements.delegateOf.map(({ ID }) => ID);
  }

  let insightsViewerOf: { costCenterIDs: string[] } | undefined;
  if (entitlements?.insights.length > 0) {
    insightsViewerOf = {
      costCenterIDs: entitlements.insights.map(({ ID }) => ID),
    };
  }

  let travelArrangerOf: string[] | undefined;
  if (entitlements?.travel.kind === "legacy-arranger") {
    travelArrangerOf = entitlements.travel.canBookFor.map(({ ID }) => ID);
  }

  let travelArrangerOfInfo: TravelArrangerOfInfo | undefined;
  if (entitlements?.travel.kind === "arranger") {
    travelArrangerOfInfo = mapTravelArrangerOfInfo(entitlements.travel);
  }

  return {
    userRoles,
    delegateOf,
    insightsViewerOf,
    travelArrangerOf,
    travelArrangerOfInfo,
  };
};
