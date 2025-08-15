import { useMemo } from "react";
import styled from "styled-components";

import { Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useCardName from "../../common/useCardName";
import useCardSecurityInfo from "../../common/useCardSecurityInfo";
import { cardStatusCodesEnums, getExpiresAt } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import CardPreview from "./CardPreview";
import {
  Capitalize,
  CardOverviewContainer,
  DescriptiveFieldContainer,
  ExpiresPlaceholder,
  Field,
  FieldDescription,
  FieldLabel,
  FieldList,
  FieldValue,
  Section,
} from "./styles";
import type { CardOverviewSectionProps } from "./types";

const FraudBlockedAlert = styled.span`
  font-size: 0.75rem;
  color: ${Colors.danger_red};
`;

const CardOverviewSection = ({ card, cardholder, mode }: CardOverviewSectionProps) => {
  const cardName = useCardName(card, cardholder);
  const cardHasCustomName = useMemo(
    () => cardName.toLowerCase() !== cardholder.fullName.toLowerCase(),
    [cardName, cardholder.fullName],
  );

  const { activeCardID, setActiveCardID, loading, cardSecurityInfo } = useCardSecurityInfo();

  return (
    <Section>
      <CardOverviewContainer>
        <CardPreview
          card={card}
          cardName={cardName}
          mode={mode}
          activeCardID={activeCardID}
          setActiveCardID={setActiveCardID}
          loading={loading}
          cardSecurityInfo={cardSecurityInfo}
        />
        <FieldList {...{ gapRem: mode === "spender" ? 1 : 1.5 }}>
          {mode === "spender" && cardHasCustomName && (
            <DescriptiveFieldContainer>
              <Field>
                <FieldLabel>Card name</FieldLabel>
                <FieldValue>
                  <Capitalize>{cardName}</Capitalize>
                </FieldValue>
              </Field>
              <FieldDescription>
                Use this name when filling out information for any purchases or invoices.
              </FieldDescription>
            </DescriptiveFieldContainer>
          )}
          <Field>
            <FieldLabel>Card number</FieldLabel>
            <FieldValue>
              <Capitalize>{card.cardFormat ?? CARD_TYPE.PHYSICAL}</Capitalize> card
              {card.last4 && ` (...${card.last4})`}
            </FieldValue>
          </Field>
          <Field>
            <FieldLabel>Expires</FieldLabel>
            {card.isProvisioning ? (
              <ExpiresPlaceholder />
            ) : (
              <FieldValue>{getExpiresAt(card.expirationYYMM)}</FieldValue>
            )}
          </Field>
          {card.statusCode === cardStatusCodesEnums.FraudBlocked && (
            <Field>
              <Icon
                {...{
                  type: "exclamation-circle",
                  theme: "filled",
                  style: {
                    color: Colors.danger_red,
                    marginRight: "0.25rem",
                    fontSize: "0.75rem",
                  },
                }}
              />
              <FraudBlockedAlert>
                Card is blocked due to potential fraudulent activity. Please contact Center Support
                for assistance.
              </FraudBlockedAlert>
            </Field>
          )}
        </FieldList>
      </CardOverviewContainer>
    </Section>
  );
};

export default CardOverviewSection;
