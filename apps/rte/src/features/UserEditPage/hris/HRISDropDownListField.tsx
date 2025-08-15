import { useCallback, useContext, useEffect } from "react";
import get from "lodash/get";
import styled from "styled-components";

import { Form, Icon, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DynamicFormContext from "../../../common/DynamicFormContext";
import DataSelector from "../../../components/DataSelector";
import ReadOnlyField from "../../../components/DynamicForm/ReadOnlyField";
import { GET_USER } from "../../../services/graphql/queries";
import type { OrgConfig } from "../../../services/rest/hris";
import { fieldToUnlinkedField, type Employee } from "../../../services/rest/hris/employees";
import { UnassignedOption } from "../styledComponents";
import type { Field } from "./types";

export const UNASSIGNED = "Unassigned";

const Wrapper = styled.div`
  width: 23.375rem;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: flex-start;
  column-gap: 0.5rem;

  > i {
    margin-top: 2rem;
  }
`;
const TextBefore = styled.span`
  margin-right: 1rem;
  font-weight: 350;
  font-size: 1rem;
  line-height: 1.5rem;
  color: ${Colors.primary};
`;

const getChildren = (
  children: unknown[],
  addUnassigned: boolean,
  { optionValue = "name" }: { optionValue?: string },
) => {
  if (addUnassigned) {
    return [
      {
        ID: UNASSIGNED,
        [optionValue]: <UnassignedOption>{UNASSIGNED}</UnassignedOption>,
      },
      ...children,
    ];
  }

  return children;
};

type Entity = Record<string, string | { ID: string; name: string }>;

type HRISDropDownListFieldProps = {
  employee: Employee;
  employeeProperty: string;
  entity: Entity;
  field: Field;
  orgConfig: OrgConfig;
  isRequired?: boolean;
  manager?: Employee | null | undefined;
  optionsAreExternallyControlled?: boolean;
};
export const HRISDropDownListField = ({
  entity,
  field,
  employee,
  manager,
  employeeProperty,
  orgConfig,
  optionsAreExternallyControlled,
  isRequired: isRequiredForLinkage,
}: HRISDropDownListFieldProps) => {
  const {
    name,
    property,
    isRequired,
    isEnabled,
    readOnly,
    values: children,
    validationRules: rules,
    options = {},
    defaultValue,
  } = field ?? {};

  const getEmployeeValueFn = () => {
    if (manager?.userId) {
      return manager?.userId;
    }

    return employee[employeeProperty];
  };

  const employeeValue = getEmployeeValueFn();
  const initialValue = get(entity, property, defaultValue);
  const { addUnassigned, ...fieldOptions }: { addUnassigned?: boolean } & Record<string, unknown> =
    options || {};

  const {
    form,
    onChange,
    filedRulesNormalizer,
    canEdit,
    setHrisUnlinkedFields,
    hrisUnlinkedFields,
  } = useContext(DynamicFormContext);

  const unlinkedField = fieldToUnlinkedField[employeeProperty];
  const isLinked = !hrisUnlinkedFields.includes(unlinkedField);
  const disabledLinkage = !!isRequiredForLinkage && !employeeValue && !isLinked;

  useEffect(() => {
    if (!optionsAreExternallyControlled || !isLinked) return;
    if (!field.values?.some(({ ID }) => ID === employeeValue)) {
      setHrisUnlinkedFields((current: string[]) => [...current, unlinkedField]);
    }
  }, [
    field.values,
    employeeValue,
    optionsAreExternallyControlled,
    isLinked,
    unlinkedField,
    setHrisUnlinkedFields,
  ]);

  const isInitialLinked = !employee.unlinkedFields?.includes(unlinkedField);

  useEffect(() => {
    setHrisUnlinkedFields((current: string[]) =>
      isInitialLinked ? current : [...current, unlinkedField],
    );
  }, [isInitialLinked, property, setHrisUnlinkedFields, employeeProperty, unlinkedField]);

  const handleLinkToggle = useCallback(() => {
    if (isLinked) {
      setHrisUnlinkedFields((current: string[]) => [...current, unlinkedField]);
      return;
    }
    const defaultNullValue = addUnassigned ? UNASSIGNED : null;
    form.setFieldsValue({
      [property]: employeeValue ?? defaultNullValue,
    });
    setHrisUnlinkedFields((current: string[]) =>
      current.filter((fieldMapping) => fieldMapping !== unlinkedField),
    );
  }, [
    addUnassigned,
    isLinked,
    employeeValue,
    form,
    property,
    setHrisUnlinkedFields,
    unlinkedField,
  ]);

  if (!canEdit || readOnly) {
    const [initialID, initialName] =
      typeof initialValue === "string"
        ? [initialValue, initialValue]
        : [initialValue?.ID, initialValue?.name];
    const child = children?.find((chld) => chld.ID === initialID);
    const initialValueText = child?.name ?? initialName;
    return <ReadOnlyField entity={entity} field={field} text={initialValueText ?? ""} />;
  }

  return (
    <>
      {fieldOptions.addonBefore && <TextBefore>{fieldOptions.addonBefore}</TextBefore>}
      <Wrapper>
        <Form.Field
          as={DataSelector}
          options={{
            id: property,
            rules: filedRulesNormalizer(rules, isRequired),
            initialValue,
            onChange: (value) => {
              onChange(field, { [property]: value });
            },
          }}
          item={{
            label: name,
            form,
          }}
          element={{
            ...fieldOptions,
            disabled: !isEnabled || isLinked,
            scrollableAreaId: property,
            children: getChildren(children ?? [], !!addUnassigned, fieldOptions),
            size: "large",
            missingValueRetrieval: {
              query: GET_USER,
              variableKey: "id",
              resultKey: "user",
            },
          }}
        />
        {disabledLinkage ? (
          <Tooltip
            title="Unable to link. Field is required, but employee has no value for this property"
            placement="bottom"
          >
            <Icon type="link" style={{ cursor: "not-allowed", opacity: 0.5 }} />
          </Tooltip>
        ) : (
          <Tooltip
            title={`${isLinked ? "Unlink from " : "Link to "} ${orgConfig.integrationName}`}
            placement="bottom"
          >
            <Icon onClick={handleLinkToggle} type={isLinked ? "disconnect" : "link"} />
          </Tooltip>
        )}
      </Wrapper>
    </>
  );
};
