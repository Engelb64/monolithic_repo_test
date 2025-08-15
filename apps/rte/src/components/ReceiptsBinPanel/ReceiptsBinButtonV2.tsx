import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Icon } from "@core/ui-legacy";

import ReceiptHistoryGreySVG from "../../assets/imgs/receipt-history-grey.svg?react";
import ReceiptHistorySVG from "../../assets/imgs/receipt-history.svg?react";
import { withShowReceiptsBinPanelFlag } from "../../services/graphql/hoc";
import { TOGGLE_SHOW_RECEIPTS_BIN_PANEL } from "../../services/graphql/mutations";
import { TooltipStyled } from "../ExpenseDetails/ReceiptTooltip";

const HeaderIcon = styled(Icon)`
  font-size: 1.125rem;
  vertical-align: 0 !important;
  width: 2.5rem;
  height: 2.5rem;
  line-height: 2.5rem !important;
  border-radius: 50%;
  position: relative;
  display: flex;
  place-content: center center;
  align-items: center;
  background-color: rgb(96 96 96 / 80%);
`;

type ReceiptsBinButtonProps = {
  error?: undefined;
  isReceiptsBinPanelVisible?: boolean;
  isSmartReceipt?: boolean;
  loading?: boolean;
  noReceipts?: boolean;
  onClick?: () => void;
};

const ReceiptsBinButton = (props: ReceiptsBinButtonProps) => {
  const { isReceiptsBinPanelVisible, onClick, noReceipts, isSmartReceipt } = props;
  const handleToggleReceiptsBin = (setShowReceiptsBinPanel) => {
    setShowReceiptsBinPanel({
      variables: {
        visible: !isReceiptsBinPanelVisible,
      },
    });
    if (onClick) onClick();
  };

  const renderIcon = (setShowReceiptsBinPanel) => (
    <HeaderIcon
      component={noReceipts ? ReceiptHistoryGreySVG : ReceiptHistorySVG}
      onClick={() => handleToggleReceiptsBin(setShowReceiptsBinPanel)}
    />
  );

  const renderWithTogglePanelMutation = () => (
    <Mutation mutation={TOGGLE_SHOW_RECEIPTS_BIN_PANEL} ignoreResults>
      {(setShowReceiptsBinPanel) =>
        isSmartReceipt ? (
          <TooltipStyled placement="bottom" title="View stored receipts">
            {renderIcon(setShowReceiptsBinPanel)}
          </TooltipStyled>
        ) : (
          renderIcon(setShowReceiptsBinPanel)
        )
      }
    </Mutation>
  );

  return renderWithTogglePanelMutation();
};

export default withShowReceiptsBinPanelFlag(
  ReceiptsBinButton,
) as unknown as React.FC<ReceiptsBinButtonProps>;
