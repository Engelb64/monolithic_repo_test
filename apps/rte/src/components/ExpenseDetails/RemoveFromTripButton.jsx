import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";

export const ButtonStyled = styled(Button)`
  border: none !important;
  margin-bottom: 1.5rem !important;
  margin-top: 1.25rem;
  margin-left: -0.625rem;

  :not(.ant-btn-background-ghost) {
    :not([disabled]) {
      border: none !important;
    }
  }

  i {
    svg {
      path {
        fill: ${Colors.midnight};
      }
    }
  }

  span {
    color: ${Colors.monumental};
    text-decoration-line: underline;
  }
`;

const RemoveFromTripButton = ({ expense, field }) => {
  const { ID } = expense;
  const { name } = field;
  const { updateExpense } = useContext(ExpenseDetailsContext);
  const isTripFieldProperty = "fields.travel.isTrip";

  const handleAddTrip = async () => {
    await updateExpense(isTripFieldProperty, ID, {
      [isTripFieldProperty]: false,
    });
  };

  return (
    <ButtonStyled ghost id="remove-from-trip-btn" onClick={handleAddTrip}>
      <Icon type="disconnect" color={Colors.monumental} />
      {name}
    </ButtonStyled>
  );
};

RemoveFromTripButton.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default RemoveFromTripButton;
