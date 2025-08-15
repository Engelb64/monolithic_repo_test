import { useCallback, useMemo } from "react";
import type { CheckboxChangeEvent } from "antd/lib/checkbox";

import { RoleCode } from "@core/access-checker";
import { Checkbox } from "@core/ui-legacy";

import { SEARCH_COST_CENTERS_BY_USERS_CONSTRAINTS } from "../../../services/graphql/queries";
import DataSelect from "./DataSelect";
import type { CostCenter, EntitlementsConfiguration, InsightsChange, OnChangeValue } from "./types";

type InsightsSelectProps = {
  availableCostCenters: CostCenter[];
  configuration: EntitlementsConfiguration;
  onChange: (change: InsightsChange) => void;
};

const InsightsSelect = ({ configuration, onChange, availableCostCenters }: InsightsSelectProps) => {
  const isFMPresent = configuration.generalRoleSelect.assignedRoles.has(RoleCode.FM);
  const value = useMemo(
    () => configuration.insights.map(({ ID, name }) => ({ key: ID, label: name })),
    [configuration.insights],
  );

  const handleSelectChange = useCallback(
    (newValue: OnChangeValue[]) => {
      onChange({
        kind: "specified",
        costCenters: newValue.map(({ key, label }) => ({ ID: key, name: label })),
      });
    },
    [onChange],
  );

  const handleAllAccessChange = useCallback(
    (event: CheckboxChangeEvent) => {
      if (event.target.checked) {
        onChange({
          kind: "all",
        });
      }
    },
    [onChange],
  );

  return (
    <div className="flex flex-col gap-2">
      <DataSelect
        id="cost-centers-insights"
        label="Give user access to insights for specific cost centers"
        value={value}
        onChange={handleSelectChange}
        disabled={isFMPresent}
        mode="multiple"
        size="large"
        allowClear
        notFoundContent="No cost centers found"
        placeholder="Select cost centers"
        query={SEARCH_COST_CENTERS_BY_USERS_CONSTRAINTS}
        queryDataField="searchCostCenters"
        serverSearchKey="searchString"
        optionKey="ID"
        optionValue="name"
        labelInValue
      />
      <Checkbox
        checked={value.length === availableCostCenters.length}
        disabled={isFMPresent}
        onChange={handleAllAccessChange}
      >
        Give user access to insights for all cost centers
      </Checkbox>
    </div>
  );
};

export default InsightsSelect;
