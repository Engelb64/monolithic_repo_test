import styled from "styled-components";

import { Button, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

export const SpenderCardActionButton = styled(Button)<{
  disabledBackground?: string;
  disabledColor?: string;
}>`
  height: 2.5rem;
  padding: 0.5rem 0.75rem;

  &[disabled],
  &[disabled]:hover {
    background: ${({ disabledBackground }) => disabledBackground ?? Colors.fog_gray} !important;
    color: ${({ disabledColor }) => disabledColor ?? Colors.navy_alpha_40.slice(0, -2)} !important;
    border: none !important;
    opacity: 0.4 !important;
  }
`;

export const ModalStyled = styled(Modal)<{ bodyFullWidth?: boolean }>`
  .ant-modal-content {
    display: flex;
    flex-direction: column;
    width: 41.6875rem;
    padding: 1.5rem;
  }

  .ant-modal-header {
    padding: 0;
    font-size: 1.125rem;
    margin-bottom: 0.5rem;
  }

  .ant-modal-body {
    flex-grow: 1;
    padding: 0 !important;
    width: ${({ bodyFullWidth }) => (bodyFullWidth ? "100%" : "32.7rem")};
    margin-bottom: 2.5rem;
  }

  .ant-modal-footer {
    padding: 0 !important;

    button {
      padding: 0.5rem 0.75rem;
      height: 2.5rem;
    }
  }
`;

export const CardOverviewContainer = styled.div`
  display: flex;
  gap: 1.5rem;
  padding: 1rem;
  border-radius: 0.25rem;
  background: ${Colors.bg_gray};
  width: 100%;
  margin-top: 0.75rem;
`;

export const FieldsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

export const Field = styled.div``;

export const FieldLabel = styled.div`
  font-size: 0.75rem;
  line-height: 1.25rem;
  font-weight: 600;
`;

export const FieldValue = styled.div<{ bold?: boolean }>`
  font-size: 1rem;
  line-height: 1.5rem;
  font-weight: ${({ bold }) => (bold ? 600 : "normal")};
`;
