import { useMemo } from "react";

import { Separator } from "@core/ui";

import InfoField from "./InfoField";
import SectionHeader from "./SectionHeader";
import type { EntitlementsConfiguration } from "./types";

type EntitlementsViewProps = {
  configuration: EntitlementsConfiguration;
  isTravelEnabled: boolean;
};

const EntitlementsInfo = ({ configuration, isTravelEnabled }: EntitlementsViewProps) => {
  const rolesInfo = useMemo(
    () =>
      [...configuration.generalRoleSelect.assignedRoles.values()].join(", ") ?? "No roles assigned",
    [configuration.generalRoleSelect.assignedRoles],
  );

  const insightsInfo = useMemo(() => {
    if (configuration.insights.length === 0) {
      return "No cost centers";
    }

    return configuration.insights.map((insight) => insight.name).join(", ");
  }, [configuration.insights]);

  const travelRoleInfo = useMemo(() => {
    if (!isTravelEnabled) {
      return null;
    }

    if (configuration.travel.kind === "manager") {
      return "Travel Manager";
    }

    if (
      configuration.travel.kind === "arranger" ||
      configuration.travel.kind === "legacy-arranger"
    ) {
      return "Travel Arranger";
    }

    if (configuration.travel.kind === "traveler") {
      return "Traveler";
    }

    return "None selected";
  }, [configuration.travel.kind, isTravelEnabled]);

  const travelArrangerInfo = useMemo(() => {
    if (!isTravelEnabled) {
      return null;
    }

    if (
      configuration.travel.kind !== "arranger" &&
      configuration.travel.kind !== "legacy-arranger"
    ) {
      return null;
    }

    if (configuration.travel.kind === "legacy-arranger") {
      return configuration.travel.canBookFor.map((user) => user.name).join(", ");
    }

    if (configuration.travel.bookingConfiguration.kind === "specified") {
      return configuration.travel.bookingConfiguration.forUsers.map((user) => user.name).join(", ");
    }

    const forUsersOfKind = configuration.travel.bookingConfiguration.forUsers;

    let forUsersOfKindInfo: string;
    if (forUsersOfKind === "all") {
      forUsersOfKindInfo = "Both guest travelers and employees";
    } else if (forUsersOfKind === "employees") {
      forUsersOfKindInfo = "Employees";
    } else {
      forUsersOfKindInfo = "Guest travelers";
    }

    const scopeInfo =
      configuration.travel.bookingConfiguration.scope === "entire-company"
        ? "the entire company"
        : configuration.travel.bookingConfiguration.scope
            .map((costCenter) => costCenter.name)
            .join(", ");

    return `${forUsersOfKindInfo} in ${scopeInfo}`;
  }, [configuration.travel, isTravelEnabled]);

  const delegateInfo = useMemo(() => {
    if (configuration.delegateOf.length === 0) {
      return "None selected";
    }

    return configuration.delegateOf.map((user) => user.name).join(", ");
  }, [configuration.delegateOf]);

  return (
    <div className="flex flex-col gap-3">
      <SectionHeader title="Roles and Permissions" />
      <InfoField label="Roles" value={rolesInfo} />
      <InfoField label="Access to insights" value={insightsInfo} />
      {travelRoleInfo && <InfoField label="Travel role" value={travelRoleInfo} />}
      {travelArrangerInfo && <InfoField label="Travel arranger for" value={travelArrangerInfo} />}
      <Separator color="neutrals-200" className="my-3" />
      <SectionHeader title="Delegate" />
      <InfoField label="Delegate for these users" value={delegateInfo} />
    </div>
  );
};

export default EntitlementsInfo;
