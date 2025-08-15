import { useCallback, useMemo } from "react";

import { SEARCH_USERS } from "../../Forms/queries";
import DataSelect from "./DataSelect";
import type { LegacyTravelArrangerConfiguration, OnChangeValue } from "./types";

export const LEGACY_TRAVEL_ARRANGER_CONFIGURATOR = "legacy-travel-arranger";

type LegacyTravelArrangerConfiguratorProps = {
  onChange: (value: LegacyTravelArrangerConfiguration) => void;
  value: LegacyTravelArrangerConfiguration;
  error?: string;
};

const LegacyTravelArrangerConfigurator = ({
  value,
  onChange,
  error,
}: LegacyTravelArrangerConfiguratorProps) => {
  const adjustedValue = useMemo(
    () => value.canBookFor.map((traveler) => ({ key: traveler.ID, label: traveler.name })),
    [value],
  );

  const handleChange = useCallback(
    (values: OnChangeValue[]) => {
      onChange({
        kind: "legacy-arranger",
        canBookFor: values.map(({ key, label }) => ({ ID: key, name: label })),
      });
    },
    [onChange],
  );

  return (
    <div className="ml-6 mt-2">
      <DataSelect
        id={LEGACY_TRAVEL_ARRANGER_CONFIGURATOR}
        label="This user is a travel arranger for the following users"
        required
        error={error}
        value={adjustedValue}
        onChange={handleChange}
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
      />
    </div>
  );
};

export default LegacyTravelArrangerConfigurator;
