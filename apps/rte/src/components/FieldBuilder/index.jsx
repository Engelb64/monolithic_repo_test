import { useCallback, useContext, useMemo, useState } from "react";
import gql from "graphql-tag";
import { get, isArray, keyBy } from "lodash";
import * as PropType from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { generateFieldRule } from "@core/rule-builder";
import { Button } from "@core/ui";
import {
  Heading,
  Icon,
  Inline,
  Button as LegacyButton,
  ListDraggable,
  Tooltip,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ERPConnectorsContext from "../../common/contexts/ERPConnectorsContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import useDraggableList from "../../common/useDraggableList";
import { deepParseJson } from "../../utils/deepParseJson";
import { getSelectedItemByProps } from "../../utils/defaultFormFieldRule";
import { processFieldRule } from "../../utils/fieldRules";
import { isReceiptField, RECEIPT_VALUES } from "../../utils/rules";
import EditDefaultFieldRuleModal from "../EditDefaultFieldRuleModal";
import FormFieldRuleCreateModal from "../FormFieldRuleCreateModal";
import FormFieldRuleEditModal from "../FormFieldRuleEditModal";

export const UPDATE_FIELD_RULE_ORDER = gql`
  mutation updateFormFieldRuleOrder(
    $formID: ID!
    $fieldID: ID!
    $ruleIDs: [ID!]
    $createdDateTime: AWSDateTime!
    $injectusers: Boolean
  ) {
    updateFormFieldRuleOrder(
      formID: $formID
      fieldID: $fieldID
      ruleIDs: $ruleIDs
      createdDateTime: $createdDateTime
      injectusers: $injectusers
    ) {
      ID
      createdDateTime
      fields {
        ID
        rules
      }
    }
  }
`;

const HelpTooltip = styled(Tooltip)`
  color: ${Colors.monumental} !important;
`;

const CardTitle = styled(Heading)`
  font-size: 1rem;
  margin-bottom: 1rem;
`;

const InlineStyled = styled(Inline)`
  align-items: flex-end !important;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const ConnectorName = styled.div`
  font-size: 0.75rem;
  font-weight: normal;
  color: ${Colors.monumental};
`;

const ListItemDraggableStyled = styled(ListDraggable.Item)`
  padding-top: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const InfoContent = styled.p`
  margin: 1rem 0;
  color: ${Colors.monumental};
`;

const SelectableInfoContent = styled(InfoContent)`
  cursor: pointer;
  color: inherit;
`;

const RuleDescription = styled(LegacyButton)`
  white-space: normal;
  text-align: left;
  height: auto;
  min-height: 1rem;

  &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.midnight} !important;
  }

  &[disabled] {
    color: ${Colors.midnight} !important;
  }
`;

const Warning = styled.p`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  vertical-align: middle;
  margin-top: 0.25rem;
  margin-bottom: 0.25rem;

  .anticon {
    font-size: 0.9rem;
    margin-right: 0.2rem;
  }
`;

// Method for update Payment Type request data for Forms components
// add default value Reimbursable
// trim the list for operators ['is', 'is NOT',] (operators from request ['is', 'is NOT', 'is one of', 'is Not one of'])
// trim the list for values ['Reimbursable', 'Card'] (values from request  ['Card', 'Mileage', 'Personal', 'Reimbursable'])
const customizePaymentTypeOptions = (item) => ({
  ...item,
  defaultValue: "Reimbursable",
  operators: ["eq", "neq"],
  valuesQuery: {
    ...item.valuesQuery,
    getOptions: (options) =>
      options?.items.filter((option) => option?.name === "Reimbursable" || option?.name === "Card"),
  },
});

const customizeReceiptOptions = (item) => ({
  ...item,
  values: RECEIPT_VALUES,
  valuesQuery: {
    optionKey: "ID",
    optionValue: "name",
  },
});

export const getValidationNotesForRule = (
  rule,
  mappingFieldsMap,
  inactiveFieldsMap,
  conditionsSelector = ({ conditions }) => conditions,
) => {
  const notes = [];
  const ruleProperties = conditionsSelector(rule).flatMap(({ property }) => property);

  const isRuleIsUsingInMapping = ruleProperties.some((property) => !!mappingFieldsMap[property]);
  if (isRuleIsUsingInMapping) {
    notes.push(
      "This rule is based on a mapping field and will not function correctly until the mapping field is removed.",
    );
  }

  const hasReferenceToDeletedField = ruleProperties.some(
    (property) => !!inactiveFieldsMap[property],
  );
  if (hasReferenceToDeletedField) {
    notes.push("This rule references a deactivated element");
  }

  return notes;
};

const FieldBuilder = ({
  authUser,
  data,
  formID,
  context,
  createdDateTime,
  containerId,
  fields,
  onMarkFormAsDraft,
  isGeneral = false,
  mappingFieldsList,
  inactiveFieldList,
  disabled,
}) => {
  const {
    name,
    property,
    tooltipContent,
    isRequired,
    isVisible,
    ID: fieldID,
    rules: fieldRules,
  } = data;
  const [showEditDefaultState, setShowEditDefaultStateModal] = useState(false);
  const [isCreateFieldRule, setIsCreateFieldRule] = useState(false);
  const [editableRule, setEditableRule] = useState(null);
  const currencyCode = useMemo(() => get(authUser, "organization.currencyCode"), [authUser]);
  const isEditable = useMemo(
    () =>
      fields.some(
        (item) =>
          (item.ID === data.referenceID || item.ID === data.ID) &&
          (!item.isLocked || item.isRuleManagementAllowedWhenLocked),
      ),
    [data.ID, data.referenceID, fields],
  );
  const expenseFields = useMemo(
    () =>
      fields
        .filter(
          ({ canBeUsedOn, property: fieldProperty }) =>
            canBeUsedOn.includes("visibilityRule") &&
            (fieldProperty !== "paymentType" || (fieldProperty === "paymentType" && isGeneral)),
        )
        .map((item) => {
          if (item.property === "paymentType") {
            return customizePaymentTypeOptions(item);
          }
          if (isReceiptField(item.property)) {
            return customizeReceiptOptions(item);
          }
          return item;
        }),
    [fields, isGeneral],
  );
  const [updateFieldRuleOrder] = useMutation(UPDATE_FIELD_RULE_ORDER);

  const onReorderRules = useCallback(
    async (newList) => {
      await updateFieldRuleOrder({
        variables: {
          formID,
          fieldID,
          ruleIDs: newList.map(({ ID }) => ID),
          createdDateTime,
          injectusers: true,
        },
      });
      onMarkFormAsDraft();
    },
    [createdDateTime, fieldID, formID, onMarkFormAsDraft, updateFieldRuleOrder],
  );

  const { list: orderedRules, setList, handleReorder } = useDraggableList([], onReorderRules);

  const parsedRules = useMemo(
    () => (fieldRules && isEditable ? deepParseJson(fieldRules) : []),
    [fieldRules, isEditable],
  );

  const rules = useMemo(() => {
    const metaData = {
      fields,
      context,
      currencyCode,
    };
    // make groupping for deleted and mapping fields
    const mappingFieldsMap = keyBy(mappingFieldsList, "property");
    const inactiveFieldsMap = keyBy(inactiveFieldList, "property");

    const processedRules = parsedRules.map((item) => {
      const processedRule = processFieldRule(item, metaData);

      const visibleRule = generateFieldRule({
        ...processedRule,
        fieldName: name,
      });

      return {
        ...visibleRule,
        ID: item.ID,
        notes: getValidationNotesForRule(item, mappingFieldsMap, inactiveFieldsMap),
      };
    });

    setList(processedRules);

    return processedRules;
  }, [
    context,
    currencyCode,
    fields,
    name,
    parsedRules,
    setList,
    inactiveFieldList,
    mappingFieldsList,
  ]);

  const { erpConnectors } = useContext(ERPConnectorsContext);

  const connector = useMemo(() => {
    let conn = null;

    if (data?.connectorID) {
      conn = erpConnectors.find((c) => c.ID === data.connectorID);
    }

    if (!conn && data?.connectorTypeCode) {
      conn = erpConnectors.find((c) => c.type === data.connectorTypeCode);
    }

    return conn || null;
  }, [data, erpConnectors]);

  const handleDragEnd = ({ source, destination }) => {
    handleReorder(source, destination);
  };

  const handleSaveDefaultFieldRule = () => {
    setShowEditDefaultStateModal(false);
    onMarkFormAsDraft();
  };

  const openAddNewRuleModal = () => {
    setIsCreateFieldRule(true);
  };

  const renderConnectorName = () =>
    connector ? <ConnectorName>Imported from {connector.name}</ConnectorName> : null;

  const renderAddRuleBtn = () => {
    if (isEditable) {
      return (
        <Button
          id="add-new-rule-btn"
          iconName="Plus"
          iconPosition="left"
          variant="secondary"
          data-testid={`add-rule-btn-${fieldID}`}
          onClick={openAddNewRuleModal}
          disabled={disabled}
          text="New rule"
          type="button"
        />
      );
    }
    return null;
  };

  const editRule = (ruleID) => {
    const rule = parsedRules.find((item) => item.ID === ruleID);

    setEditableRule(rule);
  };

  const renderRules = () => (
    <ListDraggable onDragEnd={handleDragEnd}>
      {orderedRules.map((item, index) => (
        <ListItemDraggableStyled key={item.ID} index={index} isDragDisabled={disabled}>
          <RuleDescription type="link" onClick={() => editRule(item.ID)} disabled={disabled}>
            {item.description}
            {isArray(item.notes)
              ? item.notes.map((note) => (
                  <Warning>
                    <Icon type="exclamation-circle" theme="filled" />
                    {note}
                  </Warning>
                ))
              : null}
          </RuleDescription>
        </ListItemDraggableStyled>
      ))}
    </ListDraggable>
  );

  const initialSelectedItem = getSelectedItemByProps(isVisible, isRequired);

  const defaultState = useMemo(() => {
    if (["customFields.distanceUnits", "reimbursementRate"].includes(property)) {
      return `By default ${name} is read-only and visible`;
    }
    return `${
      rules.length ? "If expense does not trigger any of the above rules make " : "By default"
    } ${name} ${rules.length ? "" : "is"} ${initialSelectedItem.label}`;
  }, [property, name, rules, initialSelectedItem]);

  const onSaveRule = () => {
    setIsCreateFieldRule(false);
    onMarkFormAsDraft();
  };

  const onUpdateRule = () => {
    setEditableRule(null);
    onMarkFormAsDraft();
  };

  return (
    <>
      <CardTitle as="h5">
        {name}
        {renderConnectorName()}
        {tooltipContent && (
          <HelpTooltip
            getPopupContainer={containerId ? () => document.getElementById(containerId) : undefined}
            title={tooltipContent}
          >
            <Icon data-testid="rule-field-help-message" type="question-circle" />
          </HelpTooltip>
        )}
      </CardTitle>
      <InlineStyled
        left="Field rules"
        right={renderAddRuleBtn()}
        leftStyle={{ color: Colors.monumental }}
      />
      {renderRules()}

      {isEditable && !disabled ? (
        <SelectableInfoContent
          onClick={() => {
            setShowEditDefaultStateModal(true);
          }}
        >
          {defaultState}.
        </SelectableInfoContent>
      ) : (
        <InfoContent>{defaultState}.</InfoContent>
      )}

      {showEditDefaultState && (
        <EditDefaultFieldRuleModal
          formID={formID}
          fieldID={fieldID}
          createdDateTime={createdDateTime}
          fieldName={name}
          property={property}
          initialValue={initialSelectedItem.key}
          onComplete={handleSaveDefaultFieldRule}
          onCancel={() => setShowEditDefaultStateModal(false)}
        />
      )}

      {isCreateFieldRule && (
        <FormFieldRuleCreateModal
          description={name}
          currencyCode={currencyCode}
          formID={formID}
          fieldID={data.ID}
          property={property}
          expenseFields={expenseFields}
          context={context}
          createdDateTime={createdDateTime}
          onSaveComplete={onSaveRule}
          onCancel={() => setIsCreateFieldRule(false)}
        />
      )}
      {editableRule && (
        <FormFieldRuleEditModal
          rule={editableRule}
          description={name}
          currencyCode={currencyCode}
          formID={formID}
          fieldID={data.ID}
          property={property}
          expenseFields={expenseFields}
          context={context}
          createdDateTime={createdDateTime}
          onSaveComplete={onUpdateRule}
          onCancel={() => setEditableRule(null)}
        />
      )}
    </>
  );
};

FieldBuilder.propTypes = {
  authUser: PropType.object,
  data: PropType.object,
  formID: PropType.string,
  context: PropType.object,
  createdDateTime: PropType.string,
  containerId: PropType.string,
  tooltipContent: PropType.string,
  fields: PropType.array,
  isGeneral: PropType.bool,
  onMarkFormAsDraft: PropType.func,
  mappingFieldsList: PropType.array,
  inactiveFieldList: PropType.array,
  disabled: PropType.bool,
};

export default withAuthUser(FieldBuilder);
