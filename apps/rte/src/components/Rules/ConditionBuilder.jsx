import { useCallback, useEffect, useMemo } from "react";
import {
  chain,
  difference,
  differenceBy,
  find,
  head,
  identity,
  isArray,
  isNil,
  sortBy,
} from "lodash";
import PropTypes from "prop-types";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";
import media from "styled-media-query";

import { useFlag } from "@core/feature-flags/clients";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";
import {
  Button,
  Form,
  Heading,
  Icon,
  Input,
  InputCurrencyNumber,
  InputNumber,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import {
  convertToDollars,
  convertToPennies,
  formatNumber,
  styleConstructor,
} from "@core/ui-legacy/utils";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { FIELD_UI_TYPES, LOGICAL_OPERATOR_LIST } from "../../utils/constants";
import { extendEntityById } from "../../utils/ruleConstructor";
import { isReceiptField, parseIfJSON } from "../../utils/rules";
import DataSelector from "../DataSelector";
import SimpleButton from "../SimpleButton";

const { Field } = Form;
const { MOBILE } = MQBreakPoints;

const OPERATOR_LABELS = {
  eq: "is",
  neq: "is NOT",
  gte: "Greater Than or Equals (≥)",
  lte: "Less Than or Equals (≤)",
  gt: "Greater Than (>)",
  lt: "Less than (<)",
  of: "is one of",
  nof: "is NOT one of",
};

const Wrapper = styled.div`
  margin: 1.5rem 0;
`;

const ActionsWrapper = styled.div`
  ${media.lessThan("medium")`
    width: 100%;
  `};
`;

const FieldWrapper = styled.div`
  display: inline-block;
  vertical-align: top;
  ${({ styling = {} }) => styleConstructor(styling)};
`;

const ConditionElementWrapper = styled.div`
  display: flex;
  margin-top: 1rem;
  margin-left: 2.625rem;
  ${media.lessThan("medium")`
    display: block;
  `};
  ${({ styling = {} }) => styleConstructor(styling)};
`;

const AddButton = styled(Button)`
  ${media.lessThan("medium")`
    width: 100%;
  `};
`;

const RemoveButtonMobile = styled(Button)`
  width: 100%;
`;

const RemoveButton = styled(SimpleButton)`
  display: inline-block;
  margin-left: 1rem;
  height: 2.25rem !important;
`;

const RemoveIcon = styled(Icon)`
  color: ${Colors.monumental} !important;
`;

const Relation = styled.div`
  display: inline-block;
  width: 2.625rem;
  text-transform: uppercase;
  color: ${Colors.monumental};
  line-height: 2.25rem;

  ${media.lessThan("medium")`
    display: block;
    width: 100%;
    margin: 1rem 0;
    text-align: center;
    line-height: unset;
  `};
`;

const HeadingStyled = styled(Heading)`
  margin-bottom: 0.5rem;

  & > div {
    vertical-align: middle;
  }

  .ant-form-item {
    margin-bottom: 0 !important;
    padding-bottom: 0 !important;
  }
`;

const getOptionsWithSubtext = (resp) =>
  resp?.items?.map((opt) => ({
    ...opt,
    subText: opt.description,
  }));

const ConditionBuilder = ({
  containerId,
  currencyCode,
  exclusionMode,
  omitOperators,
  defaultValueLabel,
  items,
  policyFields,
  form,
  logicalOperator,
  onChangeLogicalOperator,
  canChangeLogicalOperator,
  canRemove,
  shouldInitCondition,
  onUpsert,
  onRemove,
  onValidateCondition,
  onFilterPropertyOptions,
  onSortValueOptions,
}) => {
  const isMobile = useMediaQuery({
    query: MOBILE.query,
  });

  const hasListItemDescription = useFlag("release-list-item-description");
  const getCondition = (field, ID, updatedItemFragment) => {
    let newCondition = {};
    if (field) {
      const {
        property: defaultProperty,
        name,
        operators,
        defaultValue,
        defaultValueLabel: fieldDefaultValueLabel,
      } = field;
      const [defaultOperator] = operators;
      const parsedDefaultValue = parseIfJSON(defaultValue);

      newCondition = {
        field: defaultProperty,
        fieldLabel: name,
        operator: defaultOperator,
        value: parsedDefaultValue,
        valueLabel: fieldDefaultValueLabel || parsedDefaultValue?.toString() || defaultValueLabel,
      };
    }
    if (updatedItemFragment) {
      newCondition = { ...newCondition, ...updatedItemFragment };
    }
    if (ID) newCondition.ID = ID;
    return newCondition;
  };

  const upsertField = useMemo(() => {
    if (exclusionMode) {
      return chain(policyFields)
        .filter((item) => !item?.isDeleted)
        .head()
        .value();
    }

    const unusedFields = differenceBy(policyFields, items, "field");
    const unusedFieldNames = new Set(unusedFields.map(({ field }) => field));
    const filteredFields = onFilterPropertyOptions
      ? onFilterPropertyOptions(policyFields)
      : unusedFields;

    const sortedFields = sortBy(filteredFields, [
      ({ field }) => !unusedFieldNames.has(field),
      identity,
    ]);

    return head(sortedFields);
  }, [exclusionMode, items, onFilterPropertyOptions, policyFields]);

  const handleUpsertCondition = (condition) => {
    if (condition) {
      onUpsert(condition);
    } else {
      if (isNil(upsertField)) {
        return;
      }

      const newCondition = getCondition(upsertField);
      onUpsert(newCondition);
    }
  };

  const isOperatorInList = (operator, list = [ConditionOperator.OF, ConditionOperator.NOF]) =>
    list.includes(operator);

  const handleFormChange = (ID, element, val, label) => {
    const { setFields } = form;
    let updatedCondition;
    if (element === "property") {
      // Change in condition property element; need to reset other form elements
      const newField = find(policyFields, { property: val });
      updatedCondition = getCondition(newField, ID);
      setFields({
        [`${ID}-operator`]: { value: updatedCondition.operator },
        [`${ID}-value`]: { value: updatedCondition.value },
      });
    } else {
      // Change in condition operator OR value element; lookup item property
      const item = find(items, { ID });
      const { field: property } = item;
      // Init new item object with updated properties
      const fragment = {
        ...item,
        [element]: val,
      };
      if (
        element === "operator" && // Need to reset value when user switches between isOneOf/isNotOneIf and is/isNot
        ((isOperatorInList(item.operator) && !isOperatorInList(val)) ||
          (!isOperatorInList(item.operator) && isOperatorInList(val)))
      ) {
        fragment.value = null;
        fragment.valueLabel = defaultValueLabel;
        setFields({
          [`${ID}-value`]: { value: fragment.value },
        });
      }
      if (element === "value") {
        const { uiType } = find(policyFields, { property });
        // Some values need to be transformed on fragment
        switch (uiType) {
          case FIELD_UI_TYPES.inputCurrency:
            // eslint-disable-next-line no-case-declarations
            const cents = convertToPennies(val);
            fragment[element] = cents;
            fragment.valueLabel = formatNumber({
              currencyCode,
              style: "currency",
              value: val,
            });
            setFields({
              [`${ID}-value`]: { value: cents },
            });
            break;
          default:
            fragment.valueLabel = label || defaultValueLabel;
            break;
        }
      }

      updatedCondition = getCondition(null, ID, fragment);
    }
    handleUpsertCondition(updatedCondition);
  };

  useEffect(
    () => {
      if (shouldInitCondition && items.length === 0) handleUpsertCondition();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shouldInitCondition],
  );

  const renderLogicalOperator = () => {
    if (canChangeLogicalOperator) {
      const options = {
        id: "logicalOperator",
        initialValue: logicalOperator,
        onChange: (val) => onChangeLogicalOperator(val),
      };
      const element = {
        optionValue: "value",
        optionKey: "label",
        children: LOGICAL_OPERATOR_LIST,
      };
      return (
        <FieldWrapper
          styling={{
            maxWidth: "5rem",
            width: "100%",
            marginRight: "0.375rem",
          }}
        >
          {renderDropdownField(options, element)}
        </FieldWrapper>
      );
    }
    return exclusionMode ? LogicalOperator.Any : LogicalOperator.All;
  };

  const renderHeadingForExclusion = () => (
    <>And does NOT meet {renderLogicalOperator()} of these exclusions</>
  );

  const renderHeadingForCondition = () => (
    <>If an expense meets {renderLogicalOperator()} of these conditions</>
  );

  const renderHeading = () => (
    <HeadingStyled as="h5" data-testid="condition-heading" id="rule-if-expense-meets-label">
      {exclusionMode ? renderHeadingForExclusion() : renderHeadingForCondition()}
    </HeadingStyled>
  );

  const renderDropdownField = (options, element, name, item) => (
    <Field
      as={DataSelector}
      options={options}
      item={{ ...item, form }}
      element={{
        allowClear: false,
        size: "large",
        placeholder: name ? `${name} selection …` : undefined,
        ...(hasListItemDescription
          ? {
              getOptions: getOptionsWithSubtext,
            }
          : undefined),
        ...element,
        parentId: containerId,
      }}
    />
  );

  const renderInputCurrencyNumberField = (options, element) => (
    <Field
      as={InputCurrencyNumber}
      options={options}
      item={{
        key: options.ID,
        form,
      }}
      element={{
        allowClear: true,
        size: "large",
        ...element,
        parentId: containerId,
        autoFocus: true,
        formatNumberParams: {
          currencyCode,
        },
      }}
    />
  );

  const renderInputNumberField = (options) => (
    <Field
      as={InputNumber}
      options={options}
      item={{
        key: options.ID,
        form,
      }}
      element={{
        allowClear: true,
        size: "large",
        autoFocus: true,
      }}
    />
  );

  const renderSimpleTextField = (options) => (
    <Field
      as={Input}
      options={options}
      item={{
        key: options.ID,
        form,
      }}
      element={{
        allowClear: true,
        size: "large",
        autoFocus: true,
      }}
    />
  );

  const renderReadOnlyTextField = (options) => (
    <Field
      as={Input}
      options={options}
      item={{
        key: options.ID,
        form,
      }}
      element={{
        size: "large",
        readOnly: true,
      }}
    />
  );

  const getUIElement = (uiType, fieldProperty) => {
    let el = () => null;
    if (isReceiptField(fieldProperty)) {
      return renderDropdownField;
    }
    switch (uiType) {
      case FIELD_UI_TYPES.dropdown:
      case FIELD_UI_TYPES.dropdownSearch:
        el = renderDropdownField;
        break;
      case FIELD_UI_TYPES.inputCurrency:
        el = renderInputCurrencyNumberField;
        break;
      case FIELD_UI_TYPES.inputNumber:
        el = renderInputNumberField;
        break;
      case FIELD_UI_TYPES.inputText:
        el = renderSimpleTextField;
        break;
      case FIELD_UI_TYPES.toggle:
        el = renderReadOnlyTextField;
        break;
      default:
        break;
    }
    return el;
  };

  const renderProperties = (condition) => {
    const { ID, field: property, fieldLabel } = condition;

    const existingField = find(policyFields, { property });
    const isFieldDeleted = existingField && !existingField.isDeleted;

    const initialValue = isFieldDeleted ? property : fieldLabel;

    const options = {
      id: `${ID}-property`,
      initialValue,
      validateTrigger: "onChange",
      rules: [
        {
          validator: (_, val, cb) => onValidateCondition(_, val, cb, condition, "property"),
        },
      ],
      onChange: (val) => handleFormChange(ID, "property", val),
    };
    const element = {
      optionValue: "name",
      optionKey: "property",
      children: onFilterPropertyOptions
        ? onFilterPropertyOptions(policyFields, property)
        : policyFields,
      "aria-labelledby": "rule-if-expense-meets-label",
    };
    return (
      <FieldWrapper
        styling={
          isMobile
            ? {
                width: "100%",
                display: "block",
              }
            : {
                maxWidth: "20rem",
                width: "100%",
                marginRight: "0.375rem",
              }
        }
      >
        {renderDropdownField(options, element)}
      </FieldWrapper>
    );
  };

  const renderOperators = (condition) => {
    const { ID, operator, field: property } = condition;
    const { operators } = find(policyFields, { property }) || {};
    if (!operators) return null;

    const filteredOperators = difference(operators, omitOperators);
    const options = {
      id: `${ID}-operator`,
      initialValue: operator,
      validateTrigger: "onChange",
      rules: [
        {
          validator: (_, val, cb) => onValidateCondition(_, val, cb, condition, "operator"),
        },
      ],
      onChange: (val) => handleFormChange(ID, "operator", val),
    };
    const element = {
      optionValue: "name",
      optionKey: "value",
      children: filteredOperators.map((o) => ({
        name: OPERATOR_LABELS[o],
        value: o,
      })),
      disabled: filteredOperators.length <= 1,
    };
    return (
      <FieldWrapper
        key={`${property}-operator`}
        styling={
          isMobile
            ? {
                width: "100%",
                display: "block",
              }
            : {
                maxWidth: "14rem",
                width: "100%",
                marginRight: "0.375rem",
              }
        }
      >
        {renderDropdownField(options, element)}
      </FieldWrapper>
    );
  };

  const getInitialConditionValue = useCallback((uiType, condition, valuesQuery) => {
    const { operator, value, valueLabel } = condition;
    if (isNil(value)) {
      return null;
    }
    if (uiType === FIELD_UI_TYPES.inputCurrency && value) {
      return convertToDollars(value);
    }
    if (valuesQuery && [FIELD_UI_TYPES.dropdown, FIELD_UI_TYPES.dropdownSearch].includes(uiType)) {
      if (isOperatorInList(operator)) {
        const labels = isArray(valueLabel) ? valueLabel : valueLabel?.split(", ") || [];
        return isArray(value)
          ? value.map((v, i) => ({
              key: v,
              label: labels[i] ?? v,
            }))
          : [];
      }

      return {
        key: value,
        label: valueLabel,
      };
    }
    return value;
  }, []);

  const renderValue = (condition) => {
    const { ID, field: property, operator, valueLabel } = condition;
    const { uiType, name, values, valuesQuery } = find(policyFields, {
      property,
    });
    const fieldElement = getUIElement(uiType, property);
    const options = {
      id: `${ID}-value`,
      validateTrigger: "onChange",
      initialValue: getInitialConditionValue(uiType, condition, valuesQuery),
      rules: [
        {
          validator: (_, val, cb) => onValidateCondition(_, val, cb, condition, "value"),
        },
      ],
      onChange: (val, e) => {
        const isDropdown =
          isOperatorInList(operator) &&
          [FIELD_UI_TYPES.dropdownSearch, FIELD_UI_TYPES.dropdown].includes(uiType);

        if (isReceiptField(property)) {
          handleFormChange(ID, "value", val, e?.props?.title);
          return;
        }

        if (uiType === FIELD_UI_TYPES.inputText || uiType === FIELD_UI_TYPES.inputNumber) {
          handleFormChange(ID, "value", val.target.value, val);

          return;
        }

        if (valuesQuery && isDropdown) {
          handleFormChange(
            ID,
            "value",
            val.map((option) => option.key),
            val.map((option) => option.label).join(", "),
          );

          return;
        }

        if (valuesQuery && !isDropdown) {
          handleFormChange(ID, "value", val.key, val.label);

          return;
        }

        if (isDropdown) {
          handleFormChange(ID, "value", val, e.map((el) => el?.props?.title).join(", "));

          return;
        }

        handleFormChange(ID, "value", val, e?.props?.title);
      },
    };
    let element = {};
    if (values) {
      element = {
        children: values.map((v) => extendEntityById(v, "value")),
        optionKey: valuesQuery?.optionKey ? valuesQuery.optionKey : "name",
        optionValue: "name",
        sort: onSortValueOptions
          ? (vals) => onSortValueOptions(vals, ["name"], ["asc"])
          : undefined,
      };
    } else if (valuesQuery) {
      element = {
        ...valuesQuery,
        labelInValue: true,
      };
    }
    let item = {};
    if (isOperatorInList(operator)) {
      element.mode = "multiple";
    } else {
      item = {
        text: valueLabel,
      };
    }
    return (
      <FieldWrapper
        key={`${property}-value`}
        styling={
          isMobile
            ? {
                width: "100%",
                display: "block",
              }
            : { width: "100%", maxWidth: "16rem" }
        }
      >
        {fieldElement(options, element, name, item)}
      </FieldWrapper>
    );
  };

  const renderRemove = (condition) => {
    if (!canRemove) return null;
    const { ID, fieldLabel } = condition;
    return isMobile ? (
      <RemoveButtonMobile
        data-testid="remove-condition-btn"
        id={`remove-condition-${ID}-btn`}
        icon="close"
        onClick={() => onRemove(ID)}
      >
        Remove {fieldLabel} {`${exclusionMode ? "exclusion" : "condition"}`}
      </RemoveButtonMobile>
    ) : (
      <RemoveButton
        data-testid="remove-condition-btn"
        id={`remove-condition-${ID}-btn`}
        onClick={() => onRemove(ID)}
      >
        <RemoveIcon type="close" />
      </RemoveButton>
    );
  };

  const renderRelation = (idx) => {
    if (idx === 0) return null;
    return (
      <Relation>{`${
        exclusionMode || logicalOperator === LogicalOperator.Any ? "or" : "and"
      }`}</Relation>
    );
  };

  const renderCondition = (condition, idx) => {
    const { ID } = condition;
    return (
      <ConditionElementWrapper
        key={ID}
        styling={
          idx > 0 || isMobile
            ? {
                marginLeft: "unset",
                display: "block",
                marginTop: isMobile ? "1rem" : "unset",
              }
            : {}
        }
      >
        {renderRelation(idx)}
        {renderProperties(condition)}
        {renderOperators(condition)}
        {renderValue(condition)}
        {renderRemove(condition)}
      </ConditionElementWrapper>
    );
  };

  return (
    <Wrapper>
      {renderHeading()}
      {items.map(renderCondition)}
      <ConditionElementWrapper styling={isMobile ? { marginLeft: "unset", marginTop: "2rem" } : {}}>
        <ActionsWrapper>
          <AddButton
            id={`add-new-${exclusionMode ? "exclusion" : "condition"}-btn`}
            icon="plus"
            disabled={isNil(upsertField)}
            onClick={() => handleUpsertCondition()}
          >
            Add {`${exclusionMode ? "exclusion" : "condition"}`}
          </AddButton>
        </ActionsWrapper>
      </ConditionElementWrapper>
    </Wrapper>
  );
};

ConditionBuilder.defaultProps = {
  exclusionMode: false,
  omitOperators: ["neq"],
  defaultValueLabel: null,
  canRemove: true,
  shouldInitCondition: true,
};

ConditionBuilder.propTypes = {
  containerId: PropTypes.string,
  currencyCode: PropTypes.string,
  form: PropTypes.object,
  policyFields: PropTypes.array,
  items: PropTypes.array,
  logicalOperator: PropTypes.string,
  onChangeLogicalOperator: PropTypes.func,
  canChangeLogicalOperator: PropTypes.bool,
  canRemove: PropTypes.bool,
  shouldInitCondition: PropTypes.bool,
  onUpsert: PropTypes.func,
  onRemove: PropTypes.func,
  onValidateCondition: PropTypes.func,
  onFilterPropertyOptions: PropTypes.func,
  onSortValueOptions: PropTypes.func,
  exclusionMode: PropTypes.bool,
  omitOperators: PropTypes.array,
  defaultValueLabel: PropTypes.string,
};

export default ConditionBuilder;
