import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { withShowReceiptsBinPanelFlag } from "../../services/graphql/hoc";
import { TOGGLE_SHOW_RECEIPTS_BIN_PANEL } from "../../services/graphql/mutations";
import SimpleButton from "../SimpleButton";

const SimpleButtonStyled = styled(SimpleButton)`
  display: ${({ inline }) => (inline ? "inline" : "inherit")};
  font-size: ${({ isSmall }) => (isSmall ? "0.75rem" : "inherit")};
`;

const ReceiptsBinButton = (props) => {
  const { isReceiptsBinPanelVisible, onClick } = props;
  const handleToggleReceiptsBin = (setShowReceiptsBinPanel) => {
    setShowReceiptsBinPanel({
      variables: {
        visible: !isReceiptsBinPanelVisible,
      },
    });
    if (onClick) onClick();
  };

  const renderWithTogglePanelMutation = () => (
    <Mutation mutation={TOGGLE_SHOW_RECEIPTS_BIN_PANEL} ignoreResults>
      {(setShowReceiptsBinPanel) => (
        <SimpleButtonStyled
          onClick={() => handleToggleReceiptsBin(setShowReceiptsBinPanel)}
          size="large"
          type="tertiary"
          {...props}
        >
          View stored receipts
        </SimpleButtonStyled>
      )}
    </Mutation>
  );

  return renderWithTogglePanelMutation();
};

ReceiptsBinButton.propTypes = {
  isReceiptsBinPanelVisible: PropTypes.bool,
  onClick: PropTypes.func,
};

export default withShowReceiptsBinPanelFlag(ReceiptsBinButton);
