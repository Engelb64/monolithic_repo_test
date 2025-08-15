import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import TravelBagIcon from "../../assets/imgs/travel-bag-blue.svg?react";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { useIsExpenseLocked } from "../../common/useIsExpenseLocked";

const ButtonStyled = styled(Button)`
  background-color: ${Colors.fog_gray};
  border: none !important;
  width: 7.813rem;
  height: 2.5rem;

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
`;

const AddToTripButton = ({ expense }) => {
  const { isLocked } = useIsExpenseLocked(expense);
  const { ID } = expense;
  const { updateExpense } = useContext(ExpenseDetailsContext);
  const isTripFieldProperty = "fields.travel.isTrip";

  const handleAddTrip = async () => {
    await updateExpense(isTripFieldProperty, ID, {
      [isTripFieldProperty]: true,
    });
  };

  return (
    <ButtonStyled id="add-to-trip-btn" onClick={handleAddTrip} disabled={isLocked}>
      <Icon component={TravelBagIcon} color="black" />
      Add to Trip
    </ButtonStyled>
  );
};

AddToTripButton.propTypes = {
  expense: PropTypes.object,
};

export default AddToTripButton;
