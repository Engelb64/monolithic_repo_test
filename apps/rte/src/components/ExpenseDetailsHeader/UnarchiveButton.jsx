import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button } from "@core/ui-legacy";

import { UNARCHIVE_EXPENSE } from "../../services/graphql/mutations";
import { GET_EXPENSE } from "../../services/graphql/queries";

const UnarchiveButton = ({ expenseID, disabled }) => {
  const [updating, setUpdating] = useState(false);
  const [unarchiveExpense] = useMutation(UNARCHIVE_EXPENSE, {
    variables: { id: expenseID },
    refetchQueries: [
      {
        query: GET_EXPENSE,
        variables: { id: expenseID },
        onCompleted: () => setUpdating(false),
        onError: () => setUpdating(false),
      },
    ],
  });

  return (
    <Button
      {...{
        id: "unarchive-expense-btn",
        type: "quaternary",
        size: "large",
        onClick: () => {
          setUpdating(true);
          unarchiveExpense();
        },
        loading: updating,
        disabled,
      }}
    >
      Unarchive expense
    </Button>
  );
};

UnarchiveButton.propTypes = {
  expenseID: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
};

export default UnarchiveButton;
