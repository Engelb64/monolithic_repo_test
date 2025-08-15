import { memo, useMemo } from "react";
import { deepEqual } from "fast-equals";
import {
  concat,
  every,
  first,
  get,
  isArray,
  isBoolean,
  isEmpty,
  isEqual,
  isNil,
  isString,
  partition,
} from "lodash";
import PropTypes from "prop-types";
import Highlighter from "react-highlight-words";
import styled from "styled-components";

import { Ellipsis, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { parseIfJSON } from "../../../../utils/rules";
import { useExpenseHubConfiguration } from "../../../ExpenseHubConfiguration/ConfigurationContext";

const OverlineLabelStyled = styled(OverlineLabel)`
  max-width: 100%;
`;

const baseSortOrder = [
  {
    fieldId: "businessPurpose",
    direction: "asc",
    name: "Business purpose A-Z",
  },
  {
    fieldId: "businessPurpose",
    direction: "desc",
    name: "Business purpose Z-A",
  },
  {
    fieldId: "costCenter",
    direction: "asc",
    name: "Cost center A-Z",
  },
  {
    fieldId: "costCenter",
    direction: "desc",
    name: "Cost center Z-A",
  },
  {
    fieldId: "expenseType",
    direction: "asc",
    name: "Expense type A-Z",
  },
  {
    fieldId: "expenseType",
    direction: "desc",
    name: "Expense type Z-A",
  },
];

export const useExpenseColumn = (renderView, searchQuery) => {
  const { selectedFields } = useExpenseHubConfiguration() || {};

  const sortOrder = useMemo(() => {
    if (isNil(selectedFields)) {
      return baseSortOrder;
    }

    return concat(
      baseSortOrder.filter((x) => x.fieldId !== "businessPurpose"),
      selectedFields.flatMap((field) => [
        {
          fieldId: field.property,
          direction: "asc",
          name: `${field.name} A-Z`,
        },
        {
          fieldId: field.property,
          direction: "desc",
          name: `${field.name} Z-A`,
        },
      ]),
    );
  }, [selectedFields]);

  return useMemo(
    () => ({
      title: "Expense",
      dataIndex: ["costCenter", "name"],
      key: "expense",
      className: "wrap-text",
      hideOnSmall: true,
      width: 2,
      shouldCellUpdate: (record, prevRecord) => !deepEqual(record, prevRecord),
      render: (val, rec) => (
        <ExpenseColumn
          {...{
            costCenter: val,
            expense: rec,
            renderView,
            searchQuery,
          }}
        />
      ),
      sortOrder,
    }),
    [renderView, searchQuery, sortOrder],
  );
};

const checkForMultiples = (list, key, value) => {
  if (!isArray(list) || isEmpty(list)) {
    return null;
  }

  const firstItem = first(list);
  if (isNil(firstItem.ID)) {
    return null;
  }

  const firstItemKey = get(firstItem, key);

  return every(list, (item) => isEqual(get(item, key), firstItemKey))
    ? get(firstItem, value)
    : "Multiple";
};

const attendeesToText = (attendees) => {
  const names = attendees.map((attendee, index) => [attendee.fullName, index]);
  const [visibleNames, rest] = partition(names, ([, index]) => index < 2);
  const visibleNamesText = visibleNames.map(([name]) => name).join(", ");

  if (!isEmpty(rest)) {
    return `${visibleNamesText} + ${rest.length}`;
  }

  return visibleNamesText;
};

const getTextRepresentation = (field, expense) => {
  const value =
    checkForMultiples(expense.splits, field.property, field.property) ??
    get(expense, field.property);

  if (isNil(value) || (isArray(value) && isEmpty(value))) {
    return null;
  }

  if (field.property === "attendees" && isArray(value)) {
    return attendeesToText(value);
  }

  if (isBoolean(value)) {
    return value ? "Yes" : "No";
  }

  return isString(value) ? value : JSON.stringify(value);
};

const LabelContainer = styled.div`
  line-height: 20px;
  max-width: 350px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const FieldName = styled.span`
  font-weight: 550;
`;

const FieldLabel = ({ field, expense, searchQuery }) => {
  const valueText = useMemo(() => getTextRepresentation(field, expense), [expense, field]);

  const searchWords = useMemo(
    () =>
      Object.entries(searchQuery ?? {})
        .filter(([property]) => field.property === property)
        .flatMap(([, filter]) => filter.value),
    [field.property, searchQuery],
  );

  if (isNil(valueText)) {
    return null;
  }

  return (
    <LabelContainer {...{ title: valueText }}>
      <FieldName>{field.name}</FieldName>
      {": "}
      <Highlighter
        {...{
          searchWords,
          autoEscape: true,
          textToHighlight: valueText,
          highlightStyle: {
            backgroundColor: Colors.highlight_yellow,
            color: Colors.monumental,
            padding: 0,
          },
        }}
      />
    </LabelContainer>
  );
};

FieldLabel.propTypes = {
  field: PropTypes.object,
  expense: PropTypes.object,
  searchQuery: PropTypes.object,
};

const ExpenseHubColumnText = ({ expense, searchQuery }) => {
  const { selectedFields } = useExpenseHubConfiguration();

  return selectedFields.map((field) => (
    <FieldLabel
      {...{
        key: field.ID,
        field,
        expense,
        searchQuery,
      }}
    />
  ));
};

ExpenseHubColumnText.propTypes = {
  expense: PropTypes.object,
  searchQuery: PropTypes.object,
};

const GenericColumnText = ({ expense: { splits, purpose } }) => {
  const purposeLabel = checkForMultiples(splits, "purpose", "purpose") || purpose;

  return <Ellipsis {...{ length: 35, tooltip: true }}>{purposeLabel}</Ellipsis>;
};

GenericColumnText.propTypes = {
  expense: PropTypes.object,
};

const ExpenseColumn = memo(({ costCenter, expense, renderView, searchQuery }) => {
  const adjustedExpense = useMemo(
    () => ({
      ...expense,
      customFields: parseIfJSON(expense.customFields),
      splits: expense.splits?.map((split) => ({
        ...split,
        customFields: parseIfJSON(split.customFields),
      })),
    }),
    [expense],
  );

  const label = useMemo(() => {
    const costCenterNameLabel =
      checkForMultiples(adjustedExpense.splits, "costCenter.ID", "costCenterName") ??
      costCenter ??
      "Unassigned";

    const expenseTypeNameLabel =
      checkForMultiples(adjustedExpense.splits, "expenseType.ID", "expenseTypeName") ??
      adjustedExpense.expenseType?.name ??
      "Unassigned";

    return `${costCenterNameLabel} • ${expenseTypeNameLabel}`;
  }, [costCenter, adjustedExpense]);

  return (
    <OverlineLabelStyled
      {...{
        label: <Ellipsis {...{ lines: 1 }}>{label}</Ellipsis>,
        text:
          renderView === "hub" ? (
            <ExpenseHubColumnText {...{ expense: adjustedExpense, searchQuery }} />
          ) : (
            <GenericColumnText {...{ expense: adjustedExpense }} />
          ),
        styleText: {
          fontWeight: 500,
          fontSize: "0.75rem",
          color: Colors.monumental,
        },
      }}
    />
  );
});

ExpenseColumn.propTypes = {
  costCenter: PropTypes.string,
  expense: PropTypes.object,
  renderView: PropTypes.string,
  searchQuery: PropTypes.object,
};
