import { RoleCode } from "@core/access-checker";
import type { Role } from "@core/entitlements-sdk";

import type { TravelArrangerUserType, UserType } from "../../../../common/types";
import FEATURE_FLAG from "../../../../utils/featureFlags";
import type {
  ComplexTravelArrangerConfiguration,
  EntitlementsConfiguration,
  TravelArrangerCanBookForUsersOfKind,
} from "../types";
import {
  getUserRoles,
  mapCanBookForUsersOfKind,
  mapTravelArrangerOfInfo,
  mapUserType,
  parseEntitlementsConfiguration,
  shouldShowRoleInSelect,
} from "../utils";

const spenderRole: Role = {
  ID: RoleCode.SP,
  name: "Spender",
  isCustom: false,
  permissions: [],
  constraints: {},
  orgID: "test-org",
  userCount: 0,
  createdAt: new Date().toISOString(),
  userPreviews: [],
  modifiedAt: new Date().toISOString(),
};

const adminRole = {
  ID: RoleCode.FM,
  name: "Admin",
  isCustom: false,
  permissions: [],
  constraints: {},
  orgID: "test-org",
  userCount: 0,
  createdAt: new Date().toISOString(),
  userPreviews: [],
  modifiedAt: new Date().toISOString(),
};

const customRole = {
  ID: "custom-role",
  name: "Custom Role",
  isCustom: true,
  permissions: [],
  constraints: {},
  orgID: "test-org",
  userCount: 0,
  createdAt: new Date().toISOString(),
  userPreviews: [],
  modifiedAt: new Date().toISOString(),
};

describe("utils", () => {
  it("should mapUserType correctly", () => {
    const inputOutputMap: Record<TravelArrangerCanBookForUsersOfKind, TravelArrangerUserType> = {
      all: "allUsers",
      employees: "employees",
      "guest-travelers": "guestTravelers",
    };

    Object.entries(inputOutputMap).forEach(([input, output]) => {
      expect(mapUserType(input as TravelArrangerCanBookForUsersOfKind)).toBe(output);
    });
  });

  it("should mapCanBookForUsersOfKind correctly", () => {
    const inputOutputMap: Record<
      TravelArrangerUserType,
      TravelArrangerCanBookForUsersOfKind | undefined
    > = {
      allUsers: "all",
      employees: "employees",
      guestTravelers: "guest-travelers",
      selectedUsers: undefined,
    };

    Object.entries(inputOutputMap).forEach(([input, output]) => {
      expect(mapCanBookForUsersOfKind(input as TravelArrangerUserType)).toBe(output);
    });
  });

  it("should evaluate shouldShowRoleInSelect correctly", () => {
    const testCases: [Role, boolean][] = [
      [
        {
          ID: RoleCode.SP,
          name: "Spender",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        true,
      ],
      [
        {
          ID: RoleCode.FM,
          name: "Finance Manager",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        true,
      ],
      [
        {
          ID: RoleCode.CZ,
          name: "CZ",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.EA,
          name: "EA",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.expenseDelegate,
          name: "ED",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.guestTraveler,
          name: "Guest Traveler",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.insightsViewer,
          name: "Insights Viewer",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.travelArranger,
          name: "Travel Arranger",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.TM,
          name: "Travel Manager",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: RoleCode.traveler,
          name: "Traveler",
          isCustom: false,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        false,
      ],
      [
        {
          ID: "custom-role-id",
          name: "Custom Role",
          isCustom: true,
          permissions: [],
          constraints: {},
          orgID: "test-org",
          userCount: 0,
          createdAt: new Date().toISOString(),
          userPreviews: [],
          modifiedAt: new Date().toISOString(),
        },
        true,
      ],
    ];

    testCases.forEach(([role, expected]) => {
      expect(shouldShowRoleInSelect(role)).toBe(expected);
    });
  });

  it("should parse generalRoleSelect for Spender", () => {
    const output = parseEntitlementsConfiguration([], new Set(), {
      roles: [RoleCode.SP],
    } as UserType);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
  });

  it("should parse SP role even if the user is undefined", () => {
    const output = parseEntitlementsConfiguration([], new Set(), undefined);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
  });

  it("should parse generalRoleSelect for Admin", () => {
    const output = parseEntitlementsConfiguration([adminRole], new Set(), {
      roles: [RoleCode.SP, RoleCode.FM],
    } as UserType);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(2);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.FM)).toBe(true);
  });

  it("should remove guest traveler from entitlements configuration", () => {
    const output = parseEntitlementsConfiguration(
      [spenderRole],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.guestTraveler],
      } as UserType,
    );

    expect(output.hiddenRoleIDs.has(RoleCode.guestTraveler)).toBe(false);
    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
  });

  it("should parse insights", () => {
    const output = parseEntitlementsConfiguration([], new Set(), {
      roles: [RoleCode.SP, RoleCode.insightsViewer],
      insightsViewerOf: {
        costCenters: [
          { ID: "1", name: "Insight 1" },
          { ID: "2", name: "Insight 2" },
          { ID: "3", name: "Insight 3" },
        ],
      },
    } as UserType);

    expect(output.insights).toEqual([
      { ID: "1", name: "Insight 1" },
      { ID: "2", name: "Insight 2" },
      { ID: "3", name: "Insight 3" },
    ]);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.insightsViewer)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.insightsViewer)).toBe(false);
  });

  it("should parse delegateOf", () => {
    const output = parseEntitlementsConfiguration([], new Set(), {
      roles: [RoleCode.SP, RoleCode.expenseDelegate],
      delegateOf: [
        { ID: "1", firstName: "Delegate", lastName: "1" },
        { ID: "2", firstName: "Delegate", lastName: "2" },
        { ID: "3", firstName: "Delegate", lastName: "3" },
      ],
    } as UserType);

    expect(output.delegateOf).toEqual([
      { ID: "1", name: "Delegate 1" },
      { ID: "2", name: "Delegate 2" },
      { ID: "3", name: "Delegate 3" },
    ]);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.expenseDelegate)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.expenseDelegate)).toBe(false);
  });

  it("should have unspecified travel configuration", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP],
      } as UserType,
    );

    expect(output.travel).toEqual({ kind: "unspecified" });
  });

  it("should parse Travel Manager configuration", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.TM, RoleCode.traveler],
      } as UserType,
    );

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.TM)).toBe(false);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.traveler)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.TM)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.traveler)).toBe(false);
    expect(output.travel).toEqual({ kind: "manager" });
  });

  it("should parse Traveler configuration", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.traveler],
      } as UserType,
    );

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.traveler)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.traveler)).toBe(false);
    expect(output.travel).toEqual({ kind: "traveler" });
  });

  it("should parse Legacy Travel Arranger configuration", () => {
    const output = parseEntitlementsConfiguration([], new Set([FEATURE_FLAG.USER_TRAVEL]), {
      roles: [RoleCode.SP, RoleCode.travelArranger],
      travelArrangerOf: [
        { ID: "1", firstName: "Traveler", lastName: "1" },
        { ID: "2", firstName: "Traveler", lastName: "2" },
        { ID: "3", firstName: "Traveler", lastName: "3" },
      ],
    } as UserType);

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.travelArranger)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.travelArranger)).toBe(false);
    expect(output.travel).toEqual({
      kind: "legacy-arranger",
      canBookFor: [
        { ID: "1", name: "Traveler 1" },
        { ID: "2", name: "Traveler 2" },
        { ID: "3", name: "Traveler 3" },
      ],
    });
  });

  it("should parse Complex Travel Arranger configuration with selected users", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.travelArranger],
        travelArrangerOfInfo: {
          userType: "selectedUsers",
          users: [
            { ID: "1", firstName: "Traveler", lastName: "1" },
            { ID: "2", firstName: "Traveler", lastName: "2" },
            { ID: "3", firstName: "Traveler", lastName: "3" },
          ],
        },
      } as UserType,
    );

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.travelArranger)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.travelArranger)).toBe(false);
    expect(output.travel).toEqual({
      bookingConfiguration: {
        forUsers: [
          { ID: "1", name: "Traveler 1" },
          { ID: "2", name: "Traveler 2" },
          { ID: "3", name: "Traveler 3" },
        ],
        kind: "specified",
      },
      kind: "arranger",
    });
  });

  it("should parse Complex Travel Arranger configuration with entire company scope", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.travelArranger],
        travelArrangerOfInfo: {
          scope: "company",
          userType: "allUsers",
        },
      } as UserType,
    );

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.travelArranger)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.travelArranger)).toBe(false);
    expect(output.travel).toEqual({
      bookingConfiguration: {
        forUsers: "all",
        kind: "scoped",
        scope: "entire-company",
      },
      kind: "arranger",
    });
  });

  it("should parse Complex Travel Arranger configuration with cost centers scope", () => {
    const output = parseEntitlementsConfiguration(
      [],
      new Set([FEATURE_FLAG.USER_TRAVEL, FEATURE_FLAG.TRAVEL_GUEST_TRAVELER]),
      {
        roles: [RoleCode.SP, RoleCode.travelArranger],
        travelArrangerOfInfo: {
          scope: "costCenters",
          costCenters: [
            { ID: "1", name: "Cost Center 1" },
            { ID: "2", name: "Cost Center 2" },
            { ID: "3", name: "Cost Center 3" },
          ],
          userType: "employees",
        },
      } as UserType,
    );

    expect(output.generalRoleSelect.assignedRoles.size).toBe(1);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.SP)).toBe(true);
    expect(output.generalRoleSelect.assignedRoles.has(RoleCode.travelArranger)).toBe(false);
    expect(output.hiddenRoleIDs.has(RoleCode.travelArranger)).toBe(false);
    expect(output.travel).toEqual({
      bookingConfiguration: {
        forUsers: "employees",
        kind: "scoped",
        scope: [
          { ID: "1", name: "Cost Center 1" },
          { ID: "2", name: "Cost Center 2" },
          { ID: "3", name: "Cost Center 3" },
        ],
      },
      kind: "arranger",
    });
  });

  it("should return user roles based on configuration for employee", () => {
    const configuration: EntitlementsConfiguration = {
      delegateOf: [
        { ID: "1", name: "Delegate 1" },
        { ID: "2", name: "Delegate 2" },
        { ID: "3", name: "Delegate 3" },
      ],
      errors: new Map(),
      generalRoleSelect: {
        assignedRoles: new Map([
          [RoleCode.SP, spenderRole.name],
          ["custom-role", customRole.name],
        ]),
      },
      hiddenRoleIDs: new Set([RoleCode.EA]),
      insights: [
        { ID: "1", name: "Insight 1" },
        { ID: "2", name: "Insight 2" },
      ],
      travel: { kind: "manager" },
    };

    const output = getUserRoles("employee", configuration);

    expect(output).toEqual([
      RoleCode.SP,
      "custom-role",
      RoleCode.EA,
      RoleCode.expenseDelegate,
      RoleCode.insightsViewer,
      RoleCode.TM,
      RoleCode.traveler,
    ]);
  });

  it("should mapTravelArrangerOfInfo for specified users correctly", () => {
    const travelConfiguration: ComplexTravelArrangerConfiguration = {
      kind: "arranger",
      bookingConfiguration: {
        kind: "specified",
        forUsers: [
          { ID: "1", name: "User 1" },
          { ID: "2", name: "User 2" },
          { ID: "3", name: "User 3" },
        ],
      },
    };

    const output = mapTravelArrangerOfInfo(travelConfiguration);

    expect(output).toEqual({
      userType: "selectedUsers",
      users: [{ ID: "1" }, { ID: "2" }, { ID: "3" }],
    });
  });

  it("should mapTravelArrangerOfInfo for entire company correctly", () => {
    const travelConfiguration: ComplexTravelArrangerConfiguration = {
      kind: "arranger",
      bookingConfiguration: {
        forUsers: "all",
        kind: "scoped",
        scope: "entire-company",
      },
    };

    const output = mapTravelArrangerOfInfo(travelConfiguration);

    expect(output).toEqual({
      userType: "allUsers",
      scope: "company",
    });
  });

  it("should mapTravelArrangerOfInfo for cost centers correctly", () => {
    const travelConfiguration: ComplexTravelArrangerConfiguration = {
      kind: "arranger",
      bookingConfiguration: {
        forUsers: "employees",
        kind: "scoped",
        scope: [
          { ID: "1", name: "Cost Center 1" },
          { ID: "2", name: "Cost Center 2" },
          { ID: "3", name: "Cost Center 3" },
        ],
      },
    };

    const output = mapTravelArrangerOfInfo(travelConfiguration);

    expect(output).toEqual({
      costCenters: [
        { ID: "1", name: "Cost Center 1" },
        { ID: "2", name: "Cost Center 2" },
        { ID: "3", name: "Cost Center 3" },
      ],
      scope: "costCenters",
      userType: "employees",
    });
  });
});
