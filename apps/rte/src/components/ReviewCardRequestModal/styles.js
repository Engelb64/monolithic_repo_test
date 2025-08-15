import styled from "styled-components";

import { Divider, Form, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const StyledModal = styled(Modal)`
  .ant-modal-content {
    border-radius: 8px;
  }

  .ant-modal-header {
    border-radius: 8px 8px 0 0;
    padding: 0;
  }

  .ant-modal-title {
    padding: 24px;
    font-size: 1.75em !important;
    font-weight: 600 !important;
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

export const StyledDivider = styled(Divider)`
  background: ${Colors.cool_gray};
`;

export const CardInfoContainer = styled.div`
  display: flex;
  gap: 25px;
`;

export const FieldLabel = styled.div`
  font-weight: 600;
`;

export const FieldValue = styled.div``;

export const Field = styled.div`
  line-height: 1.5;
`;

export const FieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const StyledForm = styled(Form)`
  .ant-input {
    border-radius: 4px;
  }

  .ant-input-affix-wrapper {
    width: 200px;
  }

  .ant-input-suffix {
    font-weight: 600;
  }

  .ant-form-item {
    margin-bottom: 0;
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

export const CardDetailsHeader = styled.h3`
  font-weight: 700;
  line-height: 1;
`;
