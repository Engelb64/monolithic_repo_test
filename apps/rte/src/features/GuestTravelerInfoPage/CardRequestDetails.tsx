import { useCallback } from "react";

import { RoleCode } from "@core/access-checker";

import CardRequestPreviewWrapper from "../../components/CardPreview/CardRequestPreviewWrapper";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import {
  CardOverviewContainer,
  Field,
  FieldLabel,
  FieldList,
  FieldValue,
} from "../CardDetailsPage/styles";
import RequestCardActions from "./RequestCardActions";
import {
  CardRequestDetailsActionsContainer,
  ReviewButton,
  VirtualSectionStyled as SectionStyled,
  StyledCard,
} from "./styledComponents";
import {
  ActionsEnum,
  type CardRequestDetailsActionsProps,
  type CardRequestDetailsProps,
} from "./types";

const CardRequestDetailsActions = ({
  cardRequest,
  onActionClick,
}: CardRequestDetailsActionsProps) => {
  const isUserFM = useIsUserEntitledTo({ roles: [RoleCode.FM] });
  const isUserTA = useIsUserEntitledTo({ roles: [RoleCode.travelArranger] });
  const isUserTM = useIsUserEntitledTo({ roles: [RoleCode.TM] });

  const handleReviewClick = useCallback(() => {
    onActionClick(null, cardRequest, ActionsEnum.reviewCardRequest);
  }, [cardRequest, onActionClick]);

  if (isUserFM) {
    return (
      <ReviewButton
        {...{
          type: "quaternary",
          onClick: handleReviewClick,
        }}
      >
        Review
      </ReviewButton>
    );
  }

  if (isUserTA || isUserTM) {
    return (
      <RequestCardActions
        {...{
          cardRequest,
          handleActionClick: onActionClick,
        }}
      />
    );
  }

  return null;
};
const CardRequestDetails = ({ cardRequest, onActionClick }: CardRequestDetailsProps) => {
  const isFM = useIsUserEntitledTo({ roles: [RoleCode.FM] });

  return (
    <SectionStyled>
      <StyledCard>
        <CardOverviewContainer>
          <CardRequestPreviewWrapper {...{ cardRequest }} />
          <FieldList {...{ gapRem: 1 }}>
            {isFM ? (
              <>
                <Field>
                  <FieldLabel>Requested by</FieldLabel>
                  <FieldValue>{cardRequest.requestor.name}</FieldValue>
                </Field>
                {cardRequest.purpose && (
                  <Field>
                    <FieldLabel>Purpose</FieldLabel>
                    <FieldValue>{cardRequest.purpose}</FieldValue>
                  </Field>
                )}
              </>
            ) : (
              <Field>
                <FieldLabel>Status</FieldLabel>
                <FieldValue>
                  Request is submitted. Card will be issued to the cardholder once approved.
                </FieldValue>
              </Field>
            )}
          </FieldList>
          <CardRequestDetailsActionsContainer>
            <CardRequestDetailsActions {...{ cardRequest, onActionClick }} />
          </CardRequestDetailsActionsContainer>
        </CardOverviewContainer>
      </StyledCard>
    </SectionStyled>
  );
};

export default CardRequestDetails;
