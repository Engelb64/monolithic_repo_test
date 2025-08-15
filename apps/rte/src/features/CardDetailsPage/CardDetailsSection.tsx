import { identity } from "lodash";

import { FormattedNumber } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import { Field, FieldLabel, FieldList, FieldListHeader, FieldValue, Section } from "./styles";
import type { CardDetailsSectionProps } from "./types";

const CardDetailsSection = ({ card }: CardDetailsSectionProps) => (
  <Section>
    <FieldList {...{ gapRem: 1 }}>
      <FieldListHeader>Card details</FieldListHeader>
      <Field>
        <FieldLabel>Card limit</FieldLabel>
        <FieldValue>
          <FormattedNumber
            {...{
              value: convertToDollars(card.limit),
              transform: identity,
              decimalPrecision: 0,
            }}
          />
        </FieldValue>
      </Field>
      <Field>
        <FieldLabel>Frequency</FieldLabel>
        <FieldValue>Monthly</FieldValue>
      </Field>
    </FieldList>
  </Section>
);

export default CardDetailsSection;
