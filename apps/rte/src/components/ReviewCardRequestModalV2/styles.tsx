import { Tooltip } from "react-tippy";
import styled from "styled-components";

import { Form, Modal, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const StyledModal = styled(Modal)`
  .ant-modal-content {
    border-radius: 0.5rem;
  }

  .ant-modal-header {
    border-radius: 0.5rem 0.5rem 0 0;
    padding: 0;
  }

  .ant-modal-title {
    color: #001c3d;
    font-size: 1.125rem !important;
    font-style: normal;
    line-height: 1.5rem;
    padding: 1.5rem;
  }

  .ant-modal-close {
    visibility: visible !important;
    top: 0 !important;
  }

  .ant-modal-close-x {
    width: 70px;
    height: 70px;
    line-height: 70px;
  }

  .ant-modal-footer {
    [ant-click-animating-without-extra-node="true"]::after {
      display: none;
    }
  }
`;

export const CardInfoContainer = styled.div`
  display: flex;
  gap: 1.5625rem;
  background-color: ${Colors.bg_gray};
  padding: 0.75rem;
  border-radius: 0.5rem;
  margin-bottom: 1.5rem;
`;

export const FieldLabel = styled.div`
  font-weight: 600;
  color: #001c3d;
  font-size: 0.75rem;
  font-style: normal;
  line-height: 1.25rem;
  display: flex;
  align-items: center;
  gap: 0.25rem;
`;

export const FieldValue = styled.div`
  color: #001c3d;
  font-size: 1rem;
  font-style: normal;
  font-weight: ${({ virtualMultiCardsEnabled }: { virtualMultiCardsEnabled?: boolean }) =>
    virtualMultiCardsEnabled ? 600 : 500};
  line-height: 1.5rem;
`;

export const Field = styled.div`
  line-height: 1.5rem;
`;

export const FieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  .ant-form-explain {
    font-size: 0.75rem;
    font-style: normal;
    line-height: 1.25rem;
  }
`;

export const StyledForm = styled(Form)`
  .ant-input {
    border-radius: 4px;
  }

  .ant-input-affix-wrapper {
    width: 200px;
    height: 2.25rem;
  }

  .ant-input-suffix {
    font-weight: 600;
  }

  .ant-form-item {
    margin-bottom: 0 !important;
    padding-bottom: 0;
  }

  .ant-form-item-label {
    font-size: 0.5em;
    font-weight: 600;

    .ant-form-item-required::after {
      font-size: 1em;
    }
  }
`;

export const AddressTooltip = styled(Tooltip)`
  display: flex !important;
`;

export const StyledSpin = styled(Spin)`
  display: flex;
  justify-content: center;
`;
