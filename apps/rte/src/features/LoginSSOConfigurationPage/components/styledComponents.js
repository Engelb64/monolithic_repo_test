import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Button, Icon, Modal, Radio } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import Dropzone from "../../../components/Dropzone";

const dropDownStyle = `
    color: ${Colors.midnight} !important;
    background-color: ${Colors.sky};
    border-radius: 0.25rem;
`;
const iconStyle = `
    color: ${Colors.link_blue};
    font-size: 1rem;
`;

export const InfoContent = styled.p`
  color: ${Colors.midnight};
  font-weight: 350;
  margin-bottom: 0;
`;

export const ActionsWrapper = styled.div`
  display: flex;
  justify-content: end;
  margin-top: 0.25rem;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }

  button {
    padding: 0.5rem 0.75rem;
  }
`;
const media = generateMedia({
  medium: "62.75rem",
});
export const DropzoneStyled = sansProps(styled, { loading: true })(Dropzone)`
  ${media.greaterThan("medium")`
    height: 100%;
    max-height: 100%;
    overflow: hidden;
  `};
  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > div {
    height: ${({ loading }) => (loading ? "auto" : "100%")};
    margin: ${({ loading }) => (loading ? "2rem 1.5rem 0" : "inherit")};
`;
export const DropWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1.5rem 0 1rem;
  margin: 2.5rem 0 0.75rem;
`;
export const ChooseFileButton = styled(Button)`
  margin: 0.5rem 0;
`;

export const StatusStyled = styled.div`
  margin: 0.5rem 0 0 1rem;
`;

export const WarningIcon = styled(Icon)`
  color: ${Colors.danger_red};
  margin-right: 0.22rem;
`;

export const CircleIcon = styled(Icon)`
  color: ${Colors.success_green};
  margin-right: 0.22rem;
`;
export const FileNameWrapper = styled.p`
  margin: 0.5rem 0.5rem 0;
  font-weight: bold;
`;

export const UploadNewFileText = styled.p`
  font-weight: 350;
  font-size: 0.75rem;
  line-height: 1.25rem;
  text-align: center;
  margin-bottom: 5.25rem;
  color: ${Colors.dark_gray};
`;

export const LinkUploadText = styled.span`
  color: ${Colors.link_blue};
  cursor: pointer;
`;
export const DropSVGLargeIcon = styled(Icon)`
  padding-top: 0.94rem;
  font-size: 3.25rem;
  color: ${Colors.placeholder_gray};
`;

export const WrapperFileName = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 1.5rem 0 1rem;
  margin: 2.5rem 0 0.75rem;
`;

export const Title = styled.header`
  display: flex;
  justify-content: space-between;
  width: 100%;
`;

Title.Text = styled.h4`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;

export const Block = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: 1rem;

  form {
    display: flex;
    flex-direction: column;
  }

  #phone {
    border-radius: 0.25rem;
    width: 11.375rem;
    height: 2.25rem;
  }

  .ant-form-item {
    padding-bottom: 0;
    margin-bottom: 0 !important;
    max-width: 27.375rem;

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
`;

export const DataBlock = styled.div`
  display: flex;

  > * {
    &:last-child {
      margin-left: 1rem;
    }
  }
`;

Block.Title = styled.span`
  font-size: 0.75rem;
  line-height: 1.25rem;
`;
Block.Value = styled.span`
  font-size: 1rem;
  line-height: 1.5rem;
  width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: ${({ isDisabled }) => (isDisabled ? Colors.monumental : Colors.midnight)};
`;

export const ButtonStyled = styled(Button)`
  margin-top: 1.75rem;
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

export const StyledInstructionsLabel = styled.label`
  color: #1d6cd1;
  cursor: pointer;

  &:hover {
    color: #039be5;
  }
`;

export const StyledLabel = styled.label`
  margin: 0.5rem 0 0;
  font-weight: 375;
  font-size: 0.75rem;
  line-height: 1.25rem;
  color: ${Colors.midnight};
  display: block;
`;

const RadioGroup = Radio.Group;

export const RadioGroupStyled = styled(RadioGroup)`
  margin-top: 1.5rem;

  label:nth-child(2) {
    margin-bottom: 0.25rem;
  }

  .ant-radio-wrapper {
    white-space: normal;
  }
`;

export const RadioStyled = styled(Radio)`
  margin-bottom: 0.5rem;

  .ant-radio-disabled {
    .ant-radio-inner {
      background-color: ${Colors.white};
    }

    + span {
      color: ${Colors.monumental};
      line-height: 1rem;
    }
  }
`;

export const RadioGroupContainer = styled.div`
  display: inline-flex;
  flex-direction: column;
`;
