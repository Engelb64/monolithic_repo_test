import CardRequestPreviewWrapper from "../../components/CardPreview/CardRequestPreviewWrapper";
import { Field, FieldLabel, FieldList, FieldValue } from "../CardDetailsPage/styles";
import type { UserPageCardRequestDetailsProps } from "./types";
import {
  CardItemSection,
  CardOverviewContainerStyled,
  ContainerStyled,
  ReviewButton,
} from "./UserInfoPage-styled";

const UserPageCardsRequestDetails = ({
  cardRequest,
  handleReviewCardRequest,
}: UserPageCardRequestDetailsProps) => (
  <CardItemSection>
    <CardOverviewContainerStyled>
      <ContainerStyled>
        {cardRequest && <CardRequestPreviewWrapper {...{ cardRequest }} />}
        <FieldList {...{ gapRem: 0.5 }}>
          <Field>
            <FieldLabel>Requested by</FieldLabel>
            <FieldValue>{cardRequest.requestedFor?.name}</FieldValue>
          </Field>
          {cardRequest.purpose && (
            <Field>
              <FieldLabel>Purpose</FieldLabel>
              <FieldValue>{cardRequest.purpose}</FieldValue>
            </Field>
          )}
        </FieldList>
      </ContainerStyled>
      <ReviewButton
        {...{
          type: "quaternary",
          onClick: () => handleReviewCardRequest(cardRequest.ID),
          $isUserDetailsPage: true,
        }}
      >
        Review
      </ReviewButton>
    </CardOverviewContainerStyled>
  </CardItemSection>
);

export default UserPageCardsRequestDetails;
