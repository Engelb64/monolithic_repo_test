import styled from "styled-components";

import { Button, Menu, Modal } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const dropDownStyle = `
    color: ${Colors.midnight} !important;
    background-color: ${Colors.sky};
    border-radius: 0.25rem;
`;
const iconStyle = `
    color: ${Colors.link_blue};
    font-size: 1rem;
`;

export const MenuStyled = styled(Menu)`
  min-width: 14.875rem;
  border-radius: 0.25rem;
  padding: 0.75rem 0;
  border: 1px solid ${Colors.fog_gray};

  .ant-dropdown-menu-item {
    height: 2.5rem;
    padding: 0.625rem 1.5rem;
  }
`;

export const ButtonStyled = styled(Button)`
  margin: 0 0.25rem 0 0.5rem;

  :not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.monumental} !important;
  }
`;

export const ModalStyled = styled(Modal)`
  .ant-modal-header {
    padding: 1.75rem 1.75rem 1.25rem;
  }

  .ant-modal-footer {
    padding: 1.75rem !important;

    [data-testid="ok-modal"] {
      margin-left: 0.25rem;
    }
  }
`;

export const FieldsWrapper = styled.div`
  display: flex;
  margin-top: ${({ isEditForm }) => (isEditForm ? 0 : 0.125)}rem;
  ${({ isEditForm }) => (isEditForm ? "width: 18.75rem" : "")};

  .ant-row {
    width: 20rem !important;
    margin-bottom: 0 !important;
  }

  > * {
    &:last-child {
      margin-left: ${({ isEditForm }) => (isEditForm ? 0 : 0.5)}rem;
    }
  }

  .ant-form-item {
    padding-bottom: 0;

    input,
    .ant-select-selection {
      border-radius: 0.25rem !important;
    }

    li.ant-select-selection__choice {
      background-color: ${Colors.sky} !important;
      border-radius: 6.25rem !important;
      color: ${Colors.classic_blue};
      border-color: ${Colors.white} !important;
      display: flex;
      align-items: center;

      i {
        color: ${Colors.classic_blue};
        vertical-align: 0.063rem !important;
      }
    }
  }

  .ant-select-lg {
    width: 100%;
  }

  .ant-select-dropdown {
    padding: 0 0.75rem;

    li {
      font-weight: normal !important;
      padding-top: 0.563rem;
      padding-bottom: 0.563rem;

      &:hover {
        ${dropDownStyle};
        .anticon {
          ${iconStyle};
        }
      }
    }

    li.ant-select-dropdown-menu-item-selected {
      ${dropDownStyle};
      font-weight: 600 !important;

      .anticon {
        ${iconStyle};
      }
    }
  }

  .ant-input-number-disabled {
    background: ${Colors.bg_gray};
  }

  .ant-select-disabled {
    .ant-select-selection__choice__remove {
      display: block;
    }

    .ant-select-selection {
      background: ${Colors.bg_gray};
    }

    li.ant-select-selection__choice {
      background-color: ${Colors.cool_gray} !important;
      border-radius: 6.25rem !important;
      color: ${Colors.monumental};
      border-color: ${Colors.fog_gray} !important;
      display: flex;
      align-items: center;
      padding-right: 1.25rem;

      i {
        color: ${Colors.monumental};
        vertical-align: 0.063rem !important;
      }
    }
  }
`;

export const RowStyled = styled.div`
  display: flex;
`;

const getStatusCellColor = (isDeleted, isStatus) => {
  if (!isDeleted) {
    return isStatus ? Colors.success_green : "inherit";
  }
  return Colors.monumental;
};

export const StatusCellStyled = styled.span`
  color: ${({ isDeleted, isStatus = false }) => getStatusCellColor(isDeleted, isStatus)} !important;
`;

export const ActionBtn = styled.button`
  cursor: pointer;
  text-align: end;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;
