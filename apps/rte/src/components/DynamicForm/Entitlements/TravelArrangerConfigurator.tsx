import { useCallback, useMemo } from "react";

import { Text } from "@core/ui";

import { SEARCH_USERS } from "../../Forms/queries";
import DataSelect from "./DataSelect";
import { DataSelectorStyled } from "./styled-components";
import type { ComplexTravelArrangerConfiguration, CostCenter, OnChangeValue } from "./types";

export const TRAVEL_ARRANGER_CONFIGURATOR_USERS = "travel-arranger-configurator-users";
export const TRAVEL_ARRANGER_CONFIGURATOR_COST_CENTERS =
  "travel-arranger-configurator-cost-centers";

const USER_KIND = {
  all: "all",
  employees: "employees",
  guestTravelers: "guest-travelers",
  selectedUsers: "selected-users",
} as const;

const SCOPE = {
  entireCompany: "entire-company",
  costCenters: "cost-centers",
} as const;

type UserKind = (typeof USER_KIND)[keyof typeof USER_KIND];
type Scope = (typeof SCOPE)[keyof typeof SCOPE];

type TravelArrangerConfiguratorProps = {
  errors: Record<string, string>;
  onChange: (value: ComplexTravelArrangerConfiguration) => void;
  userCostCenters: CostCenter[];
  value: ComplexTravelArrangerConfiguration;
};

const TravelArrangerConfigurator = ({
  value,
  onChange,
  errors,
  userCostCenters,
}: TravelArrangerConfiguratorProps) => {
  const { bookingConfiguration } = value;

  const costCenters = useMemo(() => {
    if (
      bookingConfiguration.kind === "scoped" &&
      bookingConfiguration.scope !== SCOPE.entireCompany
    ) {
      return bookingConfiguration.scope.map(({ ID, name }) => ({ key: ID, label: name }));
    }

    return [];
  }, [bookingConfiguration]);

  const users = useMemo(() => {
    if (bookingConfiguration.kind !== "specified") {
      return [];
    }

    return bookingConfiguration.forUsers.map(({ ID, name }) => ({ key: ID, label: name }));
  }, [bookingConfiguration]);

  const userKind = useMemo(() => {
    const { forUsers } = bookingConfiguration;

    if (
      forUsers === USER_KIND.all ||
      forUsers === USER_KIND.employees ||
      forUsers === USER_KIND.guestTravelers
    ) {
      return forUsers;
    }

    return USER_KIND.selectedUsers;
  }, [bookingConfiguration]);

  const scope = useMemo(() => {
    if (bookingConfiguration.kind !== "scoped") {
      return null;
    }

    if (bookingConfiguration.scope === SCOPE.entireCompany) {
      return SCOPE.entireCompany;
    }

    return SCOPE.costCenters;
  }, [bookingConfiguration]);

  const handleUserKindChange = useCallback(
    (newUserKind: UserKind) => {
      if (newUserKind === USER_KIND.selectedUsers) {
        onChange({
          kind: "arranger",
          bookingConfiguration: {
            kind: "specified",
            forUsers: [],
          },
        });

        return;
      }

      onChange({
        kind: "arranger",
        bookingConfiguration: {
          kind: "scoped",
          forUsers: newUserKind,
          scope:
            scope === SCOPE.costCenters
              ? costCenters.map(({ key, label }) => ({ ID: key, name: label }))
              : SCOPE.entireCompany,
        },
      });
    },
    [costCenters, onChange, scope],
  );

  const handleScopeChange = useCallback(
    (newScope: Scope) => {
      if (userKind === USER_KIND.selectedUsers) {
        return;
      }

      if (newScope === SCOPE.entireCompany) {
        onChange({
          kind: "arranger",
          bookingConfiguration: {
            kind: "scoped",
            forUsers: userKind,
            scope: "entire-company",
          },
        });

        return;
      }

      onChange({
        kind: "arranger",
        bookingConfiguration: {
          kind: "scoped",
          forUsers: userKind,
          scope: [],
        },
      });
    },
    [onChange, userKind],
  );

  const handleCostCentersChange = useCallback(
    (newCostCenters: OnChangeValue[]) => {
      if (userKind === USER_KIND.selectedUsers) {
        return;
      }

      onChange({
        kind: "arranger",
        bookingConfiguration: {
          kind: "scoped",
          scope: newCostCenters.map(({ key, label }) => ({ ID: key, name: label })),
          forUsers: userKind,
        },
      });
    },
    [onChange, userKind],
  );

  const handleUsersChange = useCallback(
    (newUsers: OnChangeValue[]) => {
      if (userKind !== USER_KIND.selectedUsers) {
        return;
      }

      onChange({
        kind: "arranger",
        bookingConfiguration: {
          kind: "specified",
          forUsers: newUsers.map(({ key, label }) => ({ ID: key, name: label })),
        },
      });
    },
    [onChange, userKind],
  );

  return (
    <div className="ml-6 mt-2 flex w-[50rem] flex-col gap-3">
      <div
        className={`flex items-center gap-4 ${
          userKind === USER_KIND.selectedUsers ? "" : "justify-between"
        }`}
      >
        <Text>Can book travel for</Text>
        <DataSelectorStyled
          className="!w-[18.75rem]"
          value={userKind}
          onChange={handleUserKindChange}
        >
          {{ ID: USER_KIND.all, name: "both guest travelers and employees" }}
          {{ ID: USER_KIND.employees, name: "employees" }}
          {{ ID: USER_KIND.guestTravelers, name: "guest travelers" }}
          {{ ID: USER_KIND.selectedUsers, name: "selected users" }}
        </DataSelectorStyled>
        {userKind !== USER_KIND.selectedUsers && (
          <>
            <Text>in</Text>
            <DataSelectorStyled
              className="!w-[18.75rem]"
              value={scope}
              onChange={handleScopeChange}
            >
              {{ ID: SCOPE.entireCompany, name: "the entire company" }}
              {{ ID: SCOPE.costCenters, name: "the selected cost centers" }}
            </DataSelectorStyled>
          </>
        )}
      </div>
      {scope === SCOPE.costCenters && (
        <DataSelect
          id={TRAVEL_ARRANGER_CONFIGURATOR_COST_CENTERS}
          label="Cost centers"
          required
          error={errors[TRAVEL_ARRANGER_CONFIGURATOR_COST_CENTERS]}
          value={costCenters}
          onChange={handleCostCentersChange}
          mode="multiple"
          size="large"
          allowClear
          notFoundContent="No cost centers found"
          placeholder="Add cost centers"
          optionKey="ID"
          optionValue="name"
          labelInValue
        >
          {userCostCenters}
        </DataSelect>
      )}
      {userKind === USER_KIND.selectedUsers && (
        <DataSelect
          id={TRAVEL_ARRANGER_CONFIGURATOR_USERS}
          label="This user is a travel arranger for the following users"
          required
          value={users}
          onChange={handleUsersChange}
          mode="multiple"
          size="large"
          allowClear
          notFoundContent="No users found"
          placeholder="Add users"
          queryDataField="users"
          query={SEARCH_USERS}
          optionKey="ID"
          optionValue="fullName"
          serverSearchKey="prefix"
          labelInValue
          error={errors[TRAVEL_ARRANGER_CONFIGURATOR_USERS]}
        />
      )}
    </div>
  );
};

export default TravelArrangerConfigurator;
