import styled, { css } from "styled-components";
import media from "styled-media-query";

import {
  Actions,
  Badge,
  Button,
  Card,
  Heading,
  Icon,
  Menu,
  OverlineLabel,
  Tabs,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import CardStatus from "../../components/CardStatus";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { totalHeight } from "../../components/TopNav";
import {
  Section as CardDetailsPageSection,
  CardOverviewContainer,
  Container,
} from "../CardDetailsPage/styles";
import { EditCardButton } from "../CardDetailsPage/Title/styles";
import type {
  ActionButtonsWrapperProps,
  ActionStyledProps,
  ContainerStyledProps,
  DynamicFormWrapperProps,
  HeadingStyledProps,
  OverlineLabelStyleProps,
  SectionStyledProps,
  VirtualCardTabsWrapperProps,
} from "./types";

export const DisableMenuItem = styled.span<{ $isDisabled: boolean }>`
  color: ${({ $isDisabled }) => ($isDisabled ? Colors.monumental : Colors.primary)};
`;

export const DeactivateMenuItem = styled.span<{ $isDisabled: boolean }>`
  color: ${({ $isDisabled }) => ($isDisabled ? Colors.monumental : Colors.danger_red)};
`;

export const StyledLock = styled(Icon)`
  position: absolute;
  bottom: 10px;
  font-size: 22px;
  color: ${Colors.primary};
`;

export const MenuStyled = styled(Menu)`
  display: flex;
  flex-direction: column;
  padding: 0.75rem 0;
  border-radius: 0.25rem;
  border: 1px solid ${Colors.fog_gray};
  box-shadow: 0 0.125rem 0.625rem 0 rgb(0 0 0 / 10%);

  .ant-dropdown-menu-item {
    padding: 0.5rem 1rem;
  }

  .ant-dropdown-menu-item:hover {
    background-color: ${Colors.sky};
    font-weight: 600;
  }
`;

export const ActionBtn = styled.button<{ $disabled?: boolean }>`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.3 : 1)};
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const HeadingStyled = styled(Heading)<HeadingStyledProps>`
  opacity: ${({ isDeactivated }) => (isDeactivated ? 0.4 : 1)};
`;

export const SectionStyled = styled(Section)<SectionStyledProps>`
  max-width: 48rem;
  width: 100%;
`;

export const OverlineLabelStyled = styled(OverlineLabel)<OverlineLabelStyleProps>`
  & > label,
  div {
    font-size: ${({ flag }) => (flag ? "1rem !important;" : "0.75rem !important;")};
  }

  margin-bottom: ${(flag) => (flag ? "0 !important" : "1.5rem")};

  & label.ant-form {
    font-size: ${({ flag }) => (flag ? "1rem !important;" : "0.75rem !important;")};
  }

  & section-details__field {
    font-size: ${({ flag }) => (flag ? "1rem !important;" : "0.75rem;")};
  }
`;

export const ActionsStyled = styled(Actions)<ActionStyledProps>`
  margin-top: 1.5rem;
  ${media.lessThan("medium")`
    position: relative;
    float: left;
  `};
`;

export const CenterCardStatus = styled(CardStatus)`
  text-align: right;
`;

export const NoCardStatus = styled.p`
  text-align: right;
  color: ${Colors.monumental};
`;

export const EditButton = styled(Button)`
  float: right;
  margin-left: 0.75rem;
`;

export const UserContainer = styled.div<ContainerStyledProps>`
  ${({ flag }) =>
    flag
      ? `[class*="Section-sc"]{
        margin-bottom: 0;
      }
  
      [decorator="userTypeSection"] > div:nth-child(1) {
        display:none;
      }
      border-radius: 0.5rem;
      background-color: ${Colors.white};
      display: flex;
      flex-direction: column;
      height: ${totalHeight};
      align-items: center;
      overflow: auto;
      h4 {
        margin-bottom: 1rem;
      }
      #issue-card-btn {
        position:relative;
        top: -20px;
      }
      &::-webkit-scrollbar {
        color: rgb(255, 255, 255); // transparent
        width: 0;
      }
    `
      : `
      margin: 2.5em;
    `}
`;

export const ActivationButtonStyle = styled.div`
  display: flex;
  margin-top: 1.5rem;
  z-index: 2;

  #reactivate-usr-btn,
  #deactivate-usr-btn {
    height: 2.5rem;

    &::after {
      all: unset;
    }
  }

  #deactivate-usr-btn {
    color: ${Colors.danger_red} !important;
  }
`;

export const CardWrapper = styled.div`
  div[class="ReadOnlyField__OverlineLabelWrapper*"] {
    margin: 0 !important;
  }

  & .ant-card {
    border-radius: 10px;
    border: 1px solid ${Colors.fog_gray};
    background: ${Colors.bg_gray} !important;
  }

  & #deactivate-btn {
    border: none;
    background: ${Colors.fog_gray} !important;
    margin-left: 0;
  }
`;

const COLOR_GRAY = "#606060";

const noValueLabelCss = css`
  color: ${COLOR_GRAY} !important;
  opacity: 1 !important;
`;

export const DynamicFormWrapper = sansProps<DynamicFormWrapperProps>(styled, {
  archived: true,
  isVirtualMultiCardEnabled: false,
  areEntitlementsEnabled: false,
})("div")`
  & form {
    opacity: ${({ archived }: { archived: boolean }) => (archived ? "0.4" : "1")};
  }
   & .section-header {
      margin-bottom: ${({ isVirtualMultiCardEnabled }) =>
        isVirtualMultiCardEnabled ? "0px" : "1.25rem"};
    }

    [class*="ReadOnlyField__NoValueLabel"]{
        ${({ areEntitlementsEnabled }) => areEntitlementsEnabled && noValueLabelCss}
    }

    [class*="OverlineLabel__Text"]{
        ${({ areEntitlementsEnabled }) =>
          areEntitlementsEnabled && `color: ${COLOR_GRAY} !important;`}
        font-size: ${({ isVirtualMultiCardEnabled, areEntitlementsEnabled }) =>
          isVirtualMultiCardEnabled || areEntitlementsEnabled
            ? "1rem !important"
            : "0.75rem !important"};
        font-weight: ${({ isVirtualMultiCardEnabled, areEntitlementsEnabled }) =>
          isVirtualMultiCardEnabled && !areEntitlementsEnabled
            ? "300 !important"
            : "500 !important"};
        ${({ areEntitlementsEnabled }) => areEntitlementsEnabled && `opacity: 1 !important;`}
    }
    [class*="OverlineLabel__Label"] {
        font-size: ${({ isVirtualMultiCardEnabled, areEntitlementsEnabled }) =>
          isVirtualMultiCardEnabled && !areEntitlementsEnabled
            ? "1rem !important"
            : "0.75rem !important"};
        font-weight: ${({ isVirtualMultiCardEnabled, areEntitlementsEnabled }) =>
          isVirtualMultiCardEnabled || areEntitlementsEnabled
            ? "600 !important"
            : "700 !important"};
        ${({ areEntitlementsEnabled }) => areEntitlementsEnabled && `opacity: 1 !important;`}
    }
    & .section-details {
      margin: 0 !important;
    
    }
  div[decorator="firstSection"] > .section-details {
    display: grid;
    grid-template-columns: 4fr 1fr auto;
    grid-gap: 1rem;
    & .ant-checkbox-wrapper {
      cursor: auto;
    }
 
    & button {
      background-color: ${Colors.fog_gray};
      padding: 0.25rem 0.75rem;
      display: flex;
      justify-content: center;
      align-items: center;
      border-style: hidden !important;
    } 
  }

  & .ant-checkbox-wrapper {
    cursor: auto;
  }

  h4[class*="styles__HeadingStyled"] {
    margin-bottom:1.25rem !important;
  }
 
  }
`;

export const ActionButtonsWrapper = sansProps<ActionButtonsWrapperProps>(styled, {
  virtualcards: false,
})("div")`
${({ virtualCards }) =>
  virtualCards &&
  `
display: flex;
gap: 1rem;

#vcbuttons,
#edit-btn {
  background-color: ${Colors.fog_gray} !important;
  border:none;
  color: ${Colors.midnight} !important;
  margin-left:.2rem;
}
  `} 
  position: absolute;
  right: 1.5rem;
  z-index: 2;
`;
export const BlueLinkStyled = styled.a`
  color: ${Colors.link_blue} !important;
  text-decoration: underline;

  :hover {
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }
`;

export const TextStyled = styled.p`
  margin-top: 1.5rem;
  margin-bottom: 0;
`;
export const CardOverviewContainerStyled = styled(CardOverviewContainer)`
  justify-content: space-between;
`;

export const CardsActionsStyled = styled(Actions)`
  li {
    padding-right: 0.5rem;
  }
`;

export const ContainerStyled = styled.div`
  display: flex;
  gap: 1.5rem;
`;

export const CardPageContainerStyled = styled(Container)`
  gap: 1.5rem;
`;

export const CardStyled = styled(Card)`
  width: 100%;
  border: none;

  .ant-card-body {
    padding: 0;
  }
`;

export const ReviewButton = styled(EditCardButton)`
  justify-content: center;
`;

export const CardItemSection = styled(CardDetailsPageSection)`
  padding: 1rem;
`;

export const BadgeStyled = styled(Badge)`
  .ant-badge-dot {
    background: ${Colors.sunset_red};
    margin-right: -0.125rem;
  }
`;

export const PageTitleStyled = styled(PageTitle)`
  ${({ flag }) =>
    flag
      ? `
    position: sticky;
    top: 0;
    z-index: 5; 
    background-color: ${Colors.white};
    width: 80%;
    max-width: 58em; // 928px in figma
    margin: 0;
    padding-top: 2.5em;
    background-color: rgb(255, 255, 255);
    scrollbar-color: rgb(255, 255, 255);
    & > div {
      align-items: center !important;
      min-height: 2.75em;
    }
    #go-back-btn {
      margin-top: 0;
    }
  `
      : `
        margin-top: 0;
        margin-bottom: 1.5em;
      `}
`;

export const VirtualCardTabsStyled = styled(Tabs)<VirtualCardTabsWrapperProps>`
  ${({ guestInfoPage }) => `
    width: 80%;
  max-width: 58em;
  overflow: unset !important;
  padding-bottom: 2.5em;
  .ant-tabs-bar,
  .ant-tabs-top-bar {
    border: none;
  }
  .ant-tabs-top-bar {
    position: sticky;
    top: ${guestInfoPage ? "8.75rem" : "6.75rem"};
    z-index: 5;
    background-color: rgb(255, 255, 255);
  }
  .top-level-section-spacer {
    display: none;
  }
  .ant-divider-horizontal {
    border-bottom: 1px solid ${Colors.lunar_gray} !important;
    margin: 0.75rem 0 1.5rem !important;
  }
  .ant-tabs-tab {
    &:focus {
      outline: 2px solid ${Colors.primary};
      outline-offset: 2px;
      border-radius: 4px;
    }
    
    &:focus:not(:focus-visible) {
      outline: none;
    }
  }
  `}
`;
