import { useCallback, useContext, useEffect, type ChangeEvent, type FocusEvent } from "react";
import _get from "lodash/get";
import styled from "styled-components";

import { Form, Icon, Input, Tooltip } from "@core/ui-legacy";

import DynamicFormContext from "../../../common/DynamicFormContext";
import ReadOnlyField from "../../../components/DynamicForm/ReadOnlyField";
import { locationOptionsMap, type Employee, type OrgConfig } from "../../../services/rest/hris";
import type { Field } from "./types";

const AddressWrapper = styled.div`
  width: 23.375rem;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: flex-start;
  column-gap: 0.5rem;

  i {
    margin-top: 2rem;
  }
`;

const BILLING_ADDRESS_PROPERTY = "BILLING_ADDRESS";

type HRISAddressFieldProps = {
  employee: Employee;
  entity: Record<string, unknown>;
  field: Field;
  orgConfig: OrgConfig;
};
export const HRISAddressField = ({ entity, field, orgConfig, employee }: HRISAddressFieldProps) => {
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

  const isInitialLinked = !employee.unlinkedFields?.includes(BILLING_ADDRESS_PROPERTY);
  const isLinked = !hrisUnlinkedFields.includes(BILLING_ADDRESS_PROPERTY);

  useEffect(() => {
    setHrisUnlinkedFields((current: string[]) =>
      isInitialLinked ? current : [...current, BILLING_ADDRESS_PROPERTY],
    );
  }, [isInitialLinked, property, setHrisUnlinkedFields]);

  const location = employee[
    locationOptionsMap[orgConfig.fieldMappings.billingAddress]
  ] as Employee["homeLocation"];

  const handleLinkToggle = useCallback(() => {
    if (isLinked) {
      return setHrisUnlinkedFields((current: string[]) => [...current, BILLING_ADDRESS_PROPERTY]);
    }

    form.setFieldsValue({
      "billing.address": location?.street1,
      "billing.address2": location?.street2,
      "billing.city": location?.city,
      "billing.state": location?.state,
      "billing.postalCode": location?.zipCode,
    });

    return setHrisUnlinkedFields((current: string[]) =>
      current.filter((fieldMapping) => fieldMapping !== BILLING_ADDRESS_PROPERTY),
    );
  }, [isLinked, form, setHrisUnlinkedFields, location]);

  if (!canEdit || readOnly) {
    return <ReadOnlyField text="" entity={entity} field={field} />;
  }

  return (
    <AddressWrapper>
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
    </AddressWrapper>
  );
};

type HRISSubAddressFieldProps = {
  entity: Record<string, unknown>;
  field: Field;
};
export const HRISSubAddressField = ({ entity, field }: HRISSubAddressFieldProps) => {
  const { form, canEdit, onChange, filedRulesNormalizer, hrisUnlinkedFields } =
    useContext(DynamicFormContext);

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

  const isLinked = !hrisUnlinkedFields.includes(BILLING_ADDRESS_PROPERTY);

  if (!canEdit || readOnly) {
    return <ReadOnlyField text="" entity={entity} field={field} />;
  }

  return (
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
  );
};
