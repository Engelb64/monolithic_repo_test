import { useMemo, useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Select } from "@core/ui-legacy";
import { convertToDollars, generateRandomString } from "@core/ui-legacy/utils";

import { constructFilterQuery } from "../../../common/core-refactor/utils";
import usePersistentCache from "../../../common/usePersistentCache";
import { SPEND_BY } from "../../../services/graphql/queries";
import ComponentError from "../../ComponentError";
import { gradient } from "../Gradient";
import BarChart from "../Views/BarChart";
import DashboardTileStyled from "./DashboardTileStyled";

const { Option } = Select;

const containerId = "spend-by-custom-field-container";

const SelectStyled = styled(Select)`
  width: 15.625rem;
  margin: 0 0.75rem !important ;

  .ant-select-selection-selected-value {
    font-weight: 400 !important;
  }
`;

const SpendByCustomFields = ({ queryFilter, onDrillDownClick, customFields, loading }) => {
  const defaultCustomField = customFields?.length
    ? { key: customFields[0].property, label: customFields[0].name }
    : { key: "", label: "" };
  const [customFieldSelected, setCustomFieldSelected] = usePersistentCache(
    "InsightsCustomFieldValue",
    defaultCustomField,
  );

  const hasCustomFieldsDrillDown = useFlag("release-custom-fields-drill-down");

  const filter = useMemo(() => constructFilterQuery(queryFilter), [queryFilter]);

  const customFieldKey = get(customFieldSelected, "key", null);
  const customFieldLabel = get(customFieldSelected, "label", "");

  const handleDrillDownClick = (pivotType, id, label) => {
    const [mainPivotType, subPivotType] = pivotType.includes("customFields")
      ? pivotType.split(".")
      : [pivotType, id];
    onDrillDownClick(mainPivotType, subPivotType, label);
  };

  const {
    data,
    loading: loadingData,
    error,
  } = useQuery(SPEND_BY, {
    variables: {
      filter,
      path: customFieldKey,
      pivotType: customFieldKey,
    },
    skip: !customFieldSelected.key,
    fetchPolicy: "cache-and-network",
  });

  const isLoading = !data?.spendBy && (loading || loadingData);

  const chartData = useMemo(() => {
    if (data?.spendBy) {
      return data.spendBy
        .sort((a, b) => b.amount - a.amount)
        .map((item, index, array) => ({
          key: item.key === "-1" ? generateRandomString() : item.key,
          checked: true,
          x: item.label,
          y: convertToDollars(item.amount),
          tx: item.expenseCount,
          color: gradient[Math.trunc((gradient.length / array.length) * index) % 255],
        }));
    }
    return [];
  }, [data]);

  const getTitle = () => {
    const label = "Spend by Custom Field";
    const select = (
      <SelectStyled
        data-testid="custom-fields-dropdown"
        defaultValue={customFieldSelected}
        onChange={(value) => {
          setCustomFieldSelected(value);
        }}
        labelInValue
        getPopupContainer={() => document.getElementById(containerId)}
      >
        {customFields.map((f) => (
          <Option key={f.property} value={f.property}>
            {f.name}
          </Option>
        ))}
      </SelectStyled>
    );
    return (
      <span>
        {label}
        {select}
      </span>
    );
  };

  return (
    <DashboardTileStyled id={containerId} title={getTitle()} bordered loading={isLoading} blur>
      {error ? (
        <ComponentError bordered={false} size="large" />
      ) : (
        <BarChart
          data={chartData}
          disabledItems={["Unassigned"]}
          columns={[customFieldLabel, "Actuals"]}
          loading={isLoading}
          pivotType={customFieldKey}
          onDrillDownClick={hasCustomFieldsDrillDown ? handleDrillDownClick : undefined}
        />
      )}
    </DashboardTileStyled>
  );
};

SpendByCustomFields.propTypes = {
  customFields: PropTypes.array.isRequired,
  queryFilter: PropTypes.object,
  onDrillDownClick: PropTypes.func,
  loading: PropTypes.bool,
};

SpendByCustomFields.defaultProps = {
  queryFilter: {},
};

export default SpendByCustomFields;
