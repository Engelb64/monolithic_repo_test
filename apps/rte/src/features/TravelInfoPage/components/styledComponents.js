import styled from "styled-components";

import { Button, Modal } from "@core/ui-legacy";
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

export const Title = styled.header`
  display: flex;
  justify-content: space-between;
  width: 100%;
  align-items: center;
`;

Title.Text = styled.h2`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;

Title.Subtitle = styled.h5`
  font-size: 1rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;

Title.Description = styled.p`
  margin-bottom: 0.5rem;
  margin-top: 1rem;
`;

Title.DescriptionBlock = styled.p`
  margin-bottom: 0.5rem;
  margin-top: 0;
`;

export const Text = styled.h2`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;

export const Block = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 14.375rem;
  margin-top: ${({ isDisabled }) => (isDisabled ? "0.25rem" : "1rem")};

  form {
    display: flex;
    flex-direction: column;
  }

  #phone {
    border-radius: 0.25rem;
    width: 11.375rem;
    height: 2.25rem;
  }

  .ant-form-item-label label {
    font-weight: 600;
  }

  .ant-form-item {
    padding-bottom: 0;
    margin-bottom: 0 !important;
    ${({ isDisabledWidth }) => (isDisabledWidth ? "" : "max-width: 21.875rem;")};

    input,
    .ant-input-number,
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
    max-width: 11.4375rem;
  }

  .ant-calendar-picker-icon {
    line-height: 0;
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

  .ant-form-item-required.ant-form-item-no-colon {
    font-weight: 500;
  }
`;

export const RowBlock = styled(Block)`
  flex-direction: row;

  .ant-form-item:nth-child(2) {
    margin-left: 1em;
  }

  &.address-fields {
    .ant-form-item:nth-child(1) {
      width: 21.875rem;
    }

    .ant-form-item:nth-child(2) {
      width: 12.5rem;
    }
  }
`;
export const MarginLessBlock = styled(Block)`
  margin-top: 0;

  & > p {
    margin-top: 0;
  }
`;

export const DataBlock = styled.div`
  display: flex;

  > * {
    &:last-child {
      margin-left: 1rem;
    }
  }
`;

Block.Title = styled.h3`
  font-size: 1rem;
  line-height: 1.5rem;
  font-weight: 600;
  margin-bottom: 0;
`;
Block.Value = styled.span`
  font-size: 1rem;
  line-height: 1.5rem;
  color: ${({ isDisabled }) => (isDisabled ? Colors.placeholder_gray : Colors.midnight)};
`;

export const ButtonUpdate = styled(Button)`
  width: 4.625rem;
  height: 2rem;
  margin-top: 1.75rem;

  &.ant-btn-loading {
    width: auto;
    background-color: red;
  }
`;

export const ButtonCancel = styled(Button)`
  width: 4.375rem;
  height: 2rem;
`;

export const ButtonEdit = styled(Button)`
  width: 3.125rem;
  height: 2rem;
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
