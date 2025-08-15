import styled from "styled-components";

import {
  Button,
  Button as CButton,
  Layout as CLayout,
  FooterToolbar,
  Steps,
  Tooltip,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const Layout = styled(CLayout)`
  background: transparent !important;
  padding: 0 1rem;
`;

export const Sider = styled(CLayout.Sider)`
  padding: 0 !important;
  background: transparent !important;
  border-right: 1px solid ${Colors.lunar_gray};
`;

export const CancelBtn = styled(CButton)`
  color: ${Colors.monumental};
  margin-right: 12rem;
`;

export const FinishBtn = styled(CButton)`
  margin-left: 16.875rem;
  margin-right: 2.25rem;
`;

export const Step = styled(Steps.Step)`
  &.ant-steps-item-wait .ant-steps-item-icon > .ant-steps-icon > .ant-steps-icon-dot {
    width: 0.5625rem;
    height: 0.5625rem;
    line-height: 9px;
    margin: 0 -0.25rem;
    background: transparent;
    border: 1px solid ${Colors.link_blue};
    opacity: 0.4;
  }

  &.ant-steps-item-process .ant-steps-item-icon > .ant-steps-icon > .ant-steps-icon-dot {
    width: 0.6875rem;
    height: 0.6875rem;
    line-height: 11px;
    margin: 0 -0.3125rem;
    background: ${Colors.link_blue};
    left: 0;
  }

  &.ant-steps-item-finish .ant-steps-item-icon > .ant-steps-icon > .ant-steps-icon-dot {
    width: 0.5625rem;
    height: 0.5625rem;
    line-height: 9px;
    margin: 0 -0.25rem;
    background: ${Colors.link_blue};
  }

  .ant-steps-item-icon {
    margin-top: 1rem !important;
    margin-left: 0.375rem !important;
  }

  .ant-steps-item-tail {
    padding: 0.625rem 0 0.375rem !important;

    &::after {
      background-color: ${Colors.link_blue} !important;
      opacity: 0.4;
      margin-left: 0.9375rem !important;
      margin-top: 1rem !important;
    }
  }

  & > .ant-steps-item-container > .ant-steps-item-content {
    & > .ant-steps-item-description {
      font-style: normal;
      font-weight: normal;
      font-size: 0.75rem;
      letter-spacing: -0.015rem;
      color: ${Colors.monumental} !important;
      padding-bottom: 3.375rem;
    }

    & > .ant-steps-item-title {
      font-style: normal;
      font-weight: bold;
      font-size: 0.875rem;
      letter-spacing: -0.0187rem;
      color: ${Colors.midnight} !important;
    }
  }

  &.ant-steps-item-finish > .ant-steps-item-container > .ant-steps-item-content,
  &.ant-steps-item-wait > .ant-steps-item-container > .ant-steps-item-content {
    & > .ant-steps-item-description,
    & > .ant-steps-item-title {
      opacity: 0.4;
    }
  }
`;

export const ReportStatusMessage = styled.label`
  margin-left: 0.5rem;
  margin-right: 1.125rem;
`;

const NextButtonStyled = styled(Button)`
  ${({ disabled }) =>
    disabled
      ? `&& {
      opacity: 0.4;
      background-color: ${Colors.midnight};
      border-color: ${Colors.midnight};
      color: ${Colors.white}
    }`
      : null};
`;

NextButtonStyled.__ANT_BUTTON = true;

export const NextButton = NextButtonStyled;

export const TooltipStyled = styled(Tooltip)`
  .ant-tooltip {
    max-width: 350px;
  }
`;

export const FooterToolbarStyled = styled(FooterToolbar)`
  line-height: inherit;
  height: auto;
`;

export const WrapActionList = styled.div`
  padding-top: 1rem;
  padding-bottom: 1rem;
`;
