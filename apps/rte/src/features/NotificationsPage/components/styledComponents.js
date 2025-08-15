import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { FooterToolbar, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

const marginSmall = 0.5;
const marginMedium = 1.5;
const marginHigh = 2.5;
const widthForms = 34.45;

const media = generateMedia({
  medium: "62.75rem",
});

export const ActionsStyled = styled(FooterToolbar)`
  margin-top: ${marginHigh}rem;
  ${(props) => !props.isVisible && "display: none"};

  li:first-child {
    padding-right: ${marginSmall}rem;
  }

  ${media.greaterThan("medium")`
    padding-left: 15rem;
  `};
`;

export const RowStyled = styled(Row)`
  max-width: ${widthForms}rem !important;
  border-bottom: 1px solid ${Colors.fog_gray};
  padding: 0 0 1rem ${marginMedium}rem;

  .ant-form-item {
    .ant-form-item-label {
      font-weight: 400;

      .ant-form-item-required::after {
        color: ${(props) => (props.disabled ? Colors.monumental : Colors.midnight)};
      }
    }
  }
`;

export const BorderLessRow = styled(RowStyled)`
  border-bottom: none;
  padding-bottom: 0;
`;
