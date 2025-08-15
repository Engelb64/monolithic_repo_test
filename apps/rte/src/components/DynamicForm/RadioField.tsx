import { useContext, useMemo, type ReactNode } from "react";
import styled from "styled-components";

import { Text } from "@core/ui";
import { Form, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { cn } from "@core/ui/lib/utils";

import DynamicFormContext from "../../common/DynamicFormContext";
import type { FieldProps } from "./types";

const RadioGroup = Radio.Group;

const RadioStyled = styled(Radio)`
  .ant-radio-inner {
    border-color: ${Colors.midnight};
  }
`;

const RadioField = ({ field, entity }: FieldProps) => {
  const { name, defaultValue, property, values, decorator } = field ?? {};

  const { form, onChange, fieldTypeMap } = useContext(DynamicFormContext);

  const radioValues = useMemo(
    () =>
      values?.map(({ ID, name: label, childNode }) => {
        const ElementType = childNode && fieldTypeMap[childNode.uiType];
        let children: ReactNode = null;
        if (label) {
          children = <Text>{label}</Text>;
        }
        if (ElementType) {
          children = <ElementType field={childNode} entity={entity} />;
        }

        return (
          <RadioStyled key={ID} className="!mr-0 !flex w-fit items-center" value={ID}>
            {children}
          </RadioStyled>
        );
      }),
    [entity, fieldTypeMap, values],
  );

  return (
    <Form.Field
      {...{
        as: RadioGroup,
        options: {
          id: property,
          initialValue: defaultValue,
        },
        item: {
          form,
          label: name,
        },
        element: {
          children: radioValues,
          onChange: (e) => {
            onChange(field, { [property]: e.target.value });
          },
          className: cn("!flex flex-col gap-2", decorator),
        },
      }}
    />
  );
};

export default RadioField;
