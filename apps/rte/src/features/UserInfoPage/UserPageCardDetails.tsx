import { identity } from "lodash";

import { useFlag } from "@core/feature-flags/clients";
import { FormattedNumber } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import useCardName from "../../common/useCardName";
import useCardSecurityInfo from "../../common/useCardSecurityInfo";
import { getExpiresAt } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import CardPreview from "../CardDetailsPage/CardPreview";
import { Capitalize, Field, FieldLabel, FieldList, FieldValue } from "../CardDetailsPage/styles";
import useAdminModeActionsV2 from "../CardDetailsPage/Title/ActionsV2/adminModeActions/useAdminModeActions";
import useAdminModeActions from "../CardDetailsPage/Title/adminActions/useAdminModeActions";
import { CardDetails } from "./CardDetails";
import type { UserPageCardDetailsProps } from "./types";
import {
  CardItemSection,
  CardOverviewContainerStyled,
  CardsActionsStyled,
  ContainerStyled,
} from "./UserInfoPage-styled";

const UserPageCardDetails = ({ card, cardHolder, refetchCards }: UserPageCardDetailsProps) => {
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");

  const { activeCardID, setActiveCardID, loading, cardSecurityInfo } = useCardSecurityInfo();
  const mode = "admin";
  const cardName = useCardName(card, cardHolder);
  const { actions: actionsV2, Modals: ModalsV2 } = useAdminModeActionsV2(
    card,
    cardHolder,
    refetchCards,
    true,
  );
  const { actions, Modals } = useAdminModeActions(card, cardHolder, refetchCards, true);
  const { expirationYYMM, limit, last4, cardFormat } = card;

  return (
    <CardItemSection>
      <CardOverviewContainerStyled>
        <ContainerStyled>
          <CardPreview
            card={card}
            cardName={cardName}
            mode={mode}
            activeCardID={activeCardID}
            setActiveCardID={setActiveCardID}
            loading={loading}
            cardSecurityInfo={cardSecurityInfo}
          />
          {hasCardManagementEnhancements ? (
            <CardDetails card={card} cardSecurityInfo={cardSecurityInfo} />
          ) : (
            <FieldList gapRem={0.5}>
              <Field>
                <FieldLabel>Card number</FieldLabel>
                <FieldValue>
                  <Capitalize>{cardFormat ?? CARD_TYPE.PHYSICAL}</Capitalize> card
                  {last4 && ` (...${last4})`}
                </FieldValue>
              </Field>
              {expirationYYMM && (
                <Field>
                  <FieldLabel>Expires</FieldLabel>
                  <FieldValue>{getExpiresAt(expirationYYMM)}</FieldValue>
                </Field>
              )}
              <Field>
                <FieldLabel>Card limit</FieldLabel>
                <FieldValue>
                  <FormattedNumber
                    value={convertToDollars(limit)}
                    transform={identity}
                    decimalPrecision={0}
                  />
                  &nbsp;monthly
                </FieldValue>
              </Field>
            </FieldList>
          )}
        </ContainerStyled>
        {hasCardManagementEnhancements ? (
          <div className="absolute right-4 mr-[1px] flex gap-x-2">{actionsV2}</div>
        ) : (
          <CardsActionsStyled items={actions} />
        )}
        {hasCardManagementEnhancements ? <ModalsV2 /> : <Modals />}
      </CardOverviewContainerStyled>
    </CardItemSection>
  );
};

export default UserPageCardDetails;
