import { Icon } from "antd";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import Colors from "@core/ui-legacy/themes/colors";

import { MQBreakPoints } from "../../../../common/core-refactor/MQBreakPoints";
import SimpleButton from "../../../SimpleButton";
import Table from "../../../Table";

const { DESKTOP } = MQBreakPoints;

const media = generateMedia({
  medium: `${DESKTOP.minWidth}px`,
});

export const SimpleBlueButton = styled(SimpleButton)`
  color: ${Colors.link_blue};
  display: inline-block;
  font-size: 0.75rem;
  margin-top: 1rem;
`;

export const IconStyled = styled(Icon)`
  margin-right: 0.5rem;
  margin-left: 1rem;
`;

export const WrapTable = styled.div`
  && {
    .wrap-action-bar {
      z-index: 12 !important;
      ${media.greaterThan("medium")`
        padding-left: 17rem !important;
    `};
    }
  }
`;

const ellipsisStyle = `
    overflow: hidden;
    white-space: nowrap !important;
    text-overflow: ellipsis;
`;

export const TableStyled = styled(Table)`
  margin-bottom: 3.125rem;

  && {
    .ant-table-row-expand-icon {
      display: none;
    }

    .ant-table-row-level-0 {
      cursor: pointer;

      td {
        &:nth-child(2) {
          max-width: 15.5rem;

          & > :nth-child(3) {
            max-width: 100%;

            button {
              max-width: 100%;
              ${ellipsisStyle};
            }
          }
        }

        &:nth-child(3) {
          max-width: 0;
          ${ellipsisStyle};
        }
      }
    }
  }
`;

export const ActionBtn = styled.button`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.3 : 1)};
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;
