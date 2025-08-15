import { useCallback, useContext, useEffect, type ChangeEvent, type FocusEvent } from "react";
import _get from "lodash/get";
import styled from "styled-components";

import { Form, Icon, Input, Tooltip } from "@core/ui-legacy";

import DynamicFormContext from "../../../common/DynamicFormContext";
import ReadOnlyField from "../../../components/DynamicForm/ReadOnlyField";
import type { Employee, OrgConfig } from "../../../services/rest/hris";
import { fieldToUnlinkedField } from "../../../services/rest/hris/employees";
import type { Field } from "./types";

const Wrapper = styled.div`
  width: 32.75rem;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: flex-start;
  column-gap: 0.5rem;

  i {
    margin-top: 2rem;
  }
`;
type HRISFieldProps = {
  employee: Employee;
  employeeProperty: string;
  entity: Record<string, unknown>;
  field: Field;
  orgConfig: OrgConfig;
};

export const HRISField = ({
  employeeProperty,
  entity,
  field,
  orgConfig,
  employee,
}: HRISFieldProps) => {
  const {
    form,
    canEdit,
    onChange,
    filedRulesNormalizer,
    hrisUnlinkedFields,
    setHrisUnlinkedFields,
  } = useContext(DynamicFormContext);

  const {
    defaultValue,
    isRequired,
    isEnabled,
    readOnly,
    name,
    property,
    options,
    validationRules: rules = [],
  } = field;
  const initialValue = _get(entity, property, defaultValue ?? null);

  const unlinkedField = fieldToUnlinkedField[employeeProperty];
  const isInitialLinked = !employee.unlinkedFields?.includes(unlinkedField);

  const isLinked = !hrisUnlinkedFields.includes(unlinkedField);
  useEffect(() => {
    setHrisUnlinkedFields((current: string[]) =>
      isInitialLinked ? current : [...current, unlinkedField],
    );
  }, [isInitialLinked, property, setHrisUnlinkedFields, employeeProperty, unlinkedField]);

  const handleLinkToggle = useCallback(() => {
    if (isLinked) {
      return setHrisUnlinkedFields((current: string[]) => [...current, unlinkedField]);
    }
    form.setFieldsValue({ [property]: employee[employeeProperty] });
    return setHrisUnlinkedFields((current: string[]) =>
      current.filter((fieldMapping) => fieldMapping !== unlinkedField),
    );
  }, [isLinked, employee, form, property, setHrisUnlinkedFields, employeeProperty, unlinkedField]);

  if (!canEdit || readOnly) {
    return <ReadOnlyField text="" entity={entity} field={field} />;
  }

  return (
    <Wrapper>
      <Form.Field
        as={Input}
        options={{
          id: property,
          initialValue,
          rules: filedRulesNormalizer(rules, isRequired),
        }}
        item={{
          label: name,
          form,
        }}
        element={{
          ...options,
          size: "large",
          disabled: !isEnabled || isLinked,
          onBlur: (e: FocusEvent<HTMLInputElement>) => {
            onChange(field, { [property]: e.target.value });
          },
          onPressEnter: (e: ChangeEvent<HTMLInputElement>) => {
            onChange(field, { [property]: e.target.value });
          },
        }}
      />
      <Tooltip
        title={`${isLinked ? "Unlink from " : "Link to "} ${orgConfig.integrationName}`}
        placement="bottom"
      >
        <Icon onClick={handleLinkToggle} type={isLinked ? "disconnect" : "link"} />
      </Tooltip>
    </Wrapper>
  );
};
