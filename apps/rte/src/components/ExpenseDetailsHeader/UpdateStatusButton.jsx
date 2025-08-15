import { useContext } from "react";
import { isEmpty, isEqual, omit } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { getUpdateExpenseStatusMutation } from "../../services/graphql/mutations";

const UpdateStatusButton = ({
  id,
  expenseID,
  expenseStatus,
  validateFormOnClick,
  loading,
  disabled,
  onCompleted,
  onError,
  type,
  size,
  children,
  receiptAffidavit,
  awaitRefetch,
  onClick,
}) => {
  const {
    form,
    delegateOf,
    prioritizeRole,
    validation,
    isMatcherVisible,
    toggleBookingWarningModal,
  } = useContext(ExpenseDetailsContext);

  const [updateStatus, { loading: mutating }] = useMutation(
    getUpdateExpenseStatusMutation(awaitRefetch),
    {
      awaitRefetchQueries: true,
      onCompleted,
      onError,
      variables: {
        id: expenseID,
        status: expenseStatus,
        delegateOf,
        prioritizeRole,
      },
    },
  );

  const excludeBookingErr = (error) => {
    const prefix = "fields.travel.booking";
    const excludeFieldsErr = [`${prefix}.airfare`, `${prefix}.hotel`, `${prefix}.vehicleRental`];
    error = omit(error, excludeFieldsErr);
    if (isEmpty(error[prefix])) {
      error = omit(error, [prefix]);
    }
    if (isEmpty(error["fields.travel"])) {
      error = omit(error, ["fields.travel"]);
    }
    if (isEmpty(error["fields.forex"])) {
      error = omit(error, ["fields.forex"]);
    }
    if (isEmpty(error?.fields)) {
      error = omit(error, ["fields"]);
    }
    return error;
  };

  const handleClick = () => {
    if (isMatcherVisible) {
      toggleBookingWarningModal();
      return;
    }
    if (validateFormOnClick) {
      form.validateFields({ force: true }, (error) => {
        if (isEqual(expenseStatus, "approved")) {
          // exclude booking fields errors
          error = excludeBookingErr(error);
        }
        if (receiptAffidavit) {
          error = omit(error, ["receipt"]);
        }
        if (
          (!error || Object.keys(error).length === 0) &&
          Object.values(validation).every(({ isValid }) => isValid)
        ) {
          updateStatus();
        }
      });
    } else {
      updateStatus();
    }
    if (onClick) {
      onClick();
    }
  };

  return (
    <Button
      id={id}
      type={type}
      size={size}
      onClick={handleClick}
      loading={loading || mutating}
      disabled={disabled}
    >
      {children}
    </Button>
  );
};

UpdateStatusButton.propTypes = {
  id: PropTypes.string.isRequired,
  expenseID: PropTypes.string.isRequired,
  expenseStatus: PropTypes.string.isRequired,
  validateFormOnClick: PropTypes.bool.isRequired,
  loading: PropTypes.bool,
  disabled: PropTypes.bool,
  onClick: PropTypes.func,
  onCompleted: PropTypes.func,
  onError: PropTypes.func,
  type: PropTypes.string,
  size: PropTypes.string,
  children: PropTypes.node,
  receiptAffidavit: PropTypes.bool,
  awaitRefetch: PropTypes.bool,
};

export default UpdateStatusButton;
