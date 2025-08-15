import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import { TagStyled as Tag } from "../../Expenses/ExpenseDetailsStatus";

const STATUS_TO_COLOR = {
  [CARD_REQUEST_STATUS.APPROVED]: Colors.success_green,
  [CARD_REQUEST_STATUS.DENIED]: Colors.danger_red,
};

export const ReviewActionsContainer = styled.div`
  display: flex;
  justify-content: flex-end;

  button {
    margin-left: 8px;
  }

  [ant-click-animating-without-extra-node="true"]::after {
    display: none;
  }
`;

export const FixedWidth = styled.div`
  width: 12em;
`;

export const ProcessedMessage = styled.span`
  color: ${({ status }) => STATUS_TO_COLOR[status] ?? Colors.danger_red};
`;

export const TagStyled = styled(Tag)`
  font-size: 10px !important;
  font-weight: 450 !important;
  padding: 5px 8px !important;
  line-height: 1 !important;
`;

export const CardRequestStatusContainer = styled.div`
  display: flex;
  ${({ mode }) => mode === "REVIEW" && `justify-content: flex-end;`}
`;
