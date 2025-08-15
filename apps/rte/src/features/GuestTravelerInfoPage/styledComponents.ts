import styled from "styled-components";

import { Button, Card, Heading, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import Section from "../../components/Section";
import { MenuItemStyled } from "../CardsPage/styledComponents";

export const DynamicFormWrapper = sansProps(styled, { archived: true })("div")`
  & form {
    opacity: ${({ archived }) => (archived ? "0.4" : "1")};
  }
  & .ant-checkbox-wrapper {
    cursor: auto;
  }
  & .section-header {
    margin-bottom: 1.25rem;
  }
  & .section-details {
    margin: 0 !important;
  }
  & .section-details__field {
    margin-bottom: 0.5rem !important;
    label {
      font-size: 16px !important;
      font-weight: 600 !important;
    }
    & div {
      margin-top: 0 !important;
    }
  }
`;

export const ActionButtonsWrapper = styled.div`
  position: absolute;
  right: 1.5rem;
  display: flex;
  gap: 0.75rem;
  z-index: 2;
`;

export const ActionBtnStyled = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    margin-bottom: 1.5rem;
    background-color: ${Colors.fog_gray} !important;
    color: ${Colors.midnight} !important;
    border-color: transparent !important;
  }
`;

export const CardActionBtnStyled = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    background-color: ${Colors.fog_gray} !important;
    color: ${Colors.midnight} !important;
    border-color: transparent !important;
  }
`;

export const DeactivateButton = styled(Button)`
  color: ${Colors.danger_red} !important;
  background-color: ${Colors.fog_gray} !important;
  border-color: transparent !important;
`;

export const ReactivateButton = styled(Button)`
  margin-bottom: 1rem;
`;

export const HeadingStyled = styled(Heading)`
  margin-bottom: 1rem;
  opacity: ${({ isDeactivated }: { isDeactivated?: boolean }) => (isDeactivated ? 0.4 : 1)};
`;

export const TextStyled = styled.p`
  margin-top: 1.5rem;
  margin-bottom: 0;
`;

export const OverlineLabelStyled = styled(OverlineLabel)`
  margin-bottom: 1.5rem;

  label {
    font-size: 16px !important;
    font-weight: 600 !important;
  }
`;

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  height: 100%;
  max-width: 60rem;
  margin-left: auto;
  margin-right: auto;

  & > * {
    width: 100%;
  }

  .page-title-section-header {
    margin-bottom: 1rem;
  }
`;

export const ActionDropdownWrapper = styled.div`
  text-align: right;
  margin-left: auto;
`;

export const CardRequestButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    background-color: ${Colors.midnight} !important;
    color: ${Colors.white} !important;
    border-color: transparent !important;
    display: flex;
    align-items: center;
    padding: 0.5rem 0.75rem;
    justify-content: center;
    height: 2.5rem;
  }
`;

export const StyledCard = styled(Card)`
  background-color: ${Colors.bg_gray};
  width: 100%;
  border-radius: 0.625rem;

  .ant-card-body {
    padding: 1rem;
  }
`;

export const VirtualSectionStyled = styled(Section)`
  width: 100%;
`;

const BaseButton = styled(Button)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0.75rem;
  height: 2rem;
`;

export const EditCardButton = styled(BaseButton)`
  width: 4.125rem;

  span {
    line-height: 1.5rem;
  }
`;

export const ReviewButton = styled(BaseButton)`
  width: 4.5rem;
`;

export const BottomAlignedText = styled.span`
  display: flex;

  /* This aligns the content to the bottom */
  align-items: flex-end;
  justify-content: center;
  height: 2.75rem;
`;

export const InfoWrapper = styled(Card)`
  font-weight: 350;
  line-height: 1.5rem;
  width: 100%;
  background-color: ${Colors.bg_gray};
  border-radius: 0.5rem;
  border: 0.0625rem solid var(--lunar-gray, #f0f0f0);
  gap: 1rem;
`;

export const NewCardButton = styled(Button)`
  padding: 0.5rem 0.75rem;
  height: 2.5rem;

  i {
    width: 1.125rem;
    height: 1.125rem;
  }
`;

export const GuestPageCardsTabContainer = styled.div`
  min-height: 3.125rem;
`;

export const DefaultPageWrapper = styled.div`
  margin: 2.5rem;
`;

export const CardRequestDetailsActionsContainer = styled.div`
  margin-left: auto;
`;

export const DeleteCardRequestMenuItem = styled(MenuItemStyled)`
  color: ${Colors.danger_red};
`;
