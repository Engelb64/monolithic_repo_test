import PropTypes from "prop-types";
import styled from "styled-components";

import { Button } from "@core/ui-legacy";

const StyledButton = styled(Button)`
  margin-left: 0.5rem;
`;

const MarkPaidIndirectButton = ({ onClick, disabled }) => (
  <StyledButton
    id="mark-paid-indirect-expense-btn"
    type="quaternary"
    size="large"
    onClick={onClick}
    disabled={disabled}
  >
    Mark Paid - Indirect
  </StyledButton>
);

MarkPaidIndirectButton.propTypes = {
  onClick: PropTypes.func,
  disabled: PropTypes.bool,
};

export default MarkPaidIndirectButton;
