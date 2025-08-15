import styled from "styled-components";

import { Heading, Inline, List, Switch } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ErrorIcon, PendingIcon, SuccessIcon } from "../../components/ProgressStatusIcons";
import Section from "../../components/Section";

export const SectionStyled = styled(Section)`
  margin-bottom: 4rem;
`;

export const ManualTriggerWrapper = styled.div`
  width: 100%;
  display: flex;
  justify-content: flex-end;
  height: 0;
  margin-top: -60px;
  margin-bottom: 60px;
`;

export const ListItemStyled = styled(List.Item)`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 1rem 0;
  gap: 0.75rem;
  min-height: 6.25rem;

  :last-child {
    border-bottom: 1px solid ${Colors.fog_gray} !important;
  }
`;

export const ListItemMetaStyled = styled(List.Item.Meta)`
  .ant-list-item-meta-description {
    font-size: 0.75rem !important;
    color: ${Colors.midnight} !important;
  }

  .ant-list-item-meta-title {
    margin-bottom: 0;
  }
`;

export const HeadingStyle = styled(Heading)`
  margin-bottom: 0.625rem;
`;

export const SuccessIconStyled = styled(SuccessIcon)`
  margin-right: 0.5rem;
`;

export const ErrorIconStyled = styled(ErrorIcon)`
  margin-right: 0.5rem;
`;

export const RequiredIconStyled = styled(ErrorIcon)`
  margin-right: 0.5rem;
`;

export const SyncPendingIconStyled = styled(PendingIcon)`
  margin-right: 0.5rem;
`;

export const ActionsWrapperStyled = styled.div`
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  padding: 0;
  gap: 0.5rem;
`;

export const ListItemRow = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: ${(props) => (props.alignTop ? "flex-start" : "center")};
  padding: 0;
  gap: 1rem;
  width: 100%;
`;

export const ListItemSyncStatus = styled.div`
  color: ${Colors.midnight} !important;
  font-size: 0.875rem !important;
  font-weight: 400 !important;
`;

export const SwitchWrapper = styled(Inline)`
  color: ${Colors.midnight};
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
`;

export const SwitchStyled = styled(Switch)`
  background: ${Colors.monumental};

  &.ant-switch-checked {
    background: ${Colors.royal};
  }
`;
