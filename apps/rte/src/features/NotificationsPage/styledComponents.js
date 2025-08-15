import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

const marginSmall = 0.5;
const marginMedium = 1.5;

export const Wrapper = styled.div`
  margin-bottom: 72px;
`;

export const Header = styled.div``;
Header.Body = styled.p`
  margin-top: ${marginMedium}rem;
`;
export const Body = styled.div`
  margin-top: ${marginMedium}rem;
`;

export const Text = styled.p`
  margin: ${marginSmall}rem 0;
  max-width: 31.25rem;
`;
Body.Text = Text;

export const Note = styled.span`
  display: block;
  margin: 0;
  max-width: 31.25rem;
  color: ${Colors.monumental};
  font-size: 0.75rem;
  line-height: 1.5em;
`;
Body.Note = Note;

Body.Subtitle = styled.p`
  display: block;
  font-size: 0.75rem;
  margin: 0 0 0.5em;
`;

const dropDownStyle = `
    color: ${Colors.midnight} !important;
    background-color: ${Colors.sky};
    border-radius: 0.25rem;
`;
const iconStyle = `
    color: ${Colors.link_blue};
    font-size: 1rem;
`;

Body.Fields = styled.div`
  box-sizing: border-box;
  margin-top: ${marginSmall}rem;

  .ant-form {
    .ant-form-item {
      padding-bottom: 0;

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
        padding-right: 20px;

        i {
          color: ${Colors.monumental};
          vertical-align: 0.063rem !important;
        }
      }
    }
  }
`;
