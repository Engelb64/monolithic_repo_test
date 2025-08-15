import type { TravelArrangerOfInfo } from "../../../common/types";

type Entity = {
  ID: string;
  name: string;
};

export type CostCenter = Entity;
export type User = Entity;

export type InsightsConfiguration = CostCenter[];

type TravelManagerConfiguration = {
  kind: "manager";
};

export type LegacyTravelArrangerConfiguration = {
  canBookFor: User[];
  kind: "legacy-arranger";
};

export type TravelArrangerCanBookForUsersOfKind = "all" | "guest-travelers" | "employees";

type ScopedBookingConfiguration = {
  forUsers: TravelArrangerCanBookForUsersOfKind;
  kind: "scoped";
  scope: "entire-company" | CostCenter[];
};

type SpecifiedUsersBookingConfiguration = {
  forUsers: User[];
  kind: "specified";
};

export type TravelArrangerBookingConfiguration =
  | ScopedBookingConfiguration
  | SpecifiedUsersBookingConfiguration;

export type ComplexTravelArrangerConfiguration = {
  bookingConfiguration: TravelArrangerBookingConfiguration;
  kind: "arranger";
};

export type TravelArrangerConfiguration =
  | LegacyTravelArrangerConfiguration
  | ComplexTravelArrangerConfiguration;

type TravelerConfiguration = {
  kind: "traveler";
};

type UnspecifiedTravelConfiguration = {
  kind: "unspecified";
};

export type TravelConfiguration =
  | TravelManagerConfiguration
  | TravelArrangerConfiguration
  | TravelerConfiguration
  | UnspecifiedTravelConfiguration;

type DelegateConfiguration = User[];

type GeneralRoleSelectConfiguration = {
  assignedRoles: Map<string, string>;
};

export type EntitlementsConfiguration = {
  delegateOf: DelegateConfiguration;
  errors: Map<string, string>;
  generalRoleSelect: GeneralRoleSelectConfiguration;
  hiddenRoleIDs: Set<string>;
  insights: InsightsConfiguration;
  travel: TravelConfiguration;
};

type SpecifiedCostCentersChange = {
  costCenters: CostCenter[];
  kind: "specified";
};

type AllCostCentersChange = {
  kind: "all";
};

export type InsightsChange = SpecifiedCostCentersChange | AllCostCentersChange;

export type OnChangeValue = {
  key: string;
  label: string;
};

export type SubmitValues = {
  userRoles: string[];
  delegateOf?: string[];
  insightsViewerOf?: {
    costCenterIDs: string[];
  };
  travelArrangerOf?: string[];
  travelArrangerOfInfo?: TravelArrangerOfInfo;
};
