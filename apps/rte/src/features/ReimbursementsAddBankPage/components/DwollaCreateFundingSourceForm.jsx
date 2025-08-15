import PropTypes from "prop-types";

import { useDwollaDropin } from "../../../common/useDwollaDropin";

const DwollaCreateFundingSourceForm = ({ customerID, successHandler, errorHandler }) => {
  const [status] = useDwollaDropin({
    styles: "/external-stylesheets/dwolla-funding-source-create.css",
    success: successHandler,
    error: errorHandler,
  });

  return (
    <>
      {status === "ready" && (
        <span data-private>
          <dwolla-funding-source-create customerId={customerID} initiateMicroDeposits />
        </span>
      )}
    </>
  );
};

DwollaCreateFundingSourceForm.propTypes = {
  customerID: PropTypes.string,
  successHandler: PropTypes.func,
  errorHandler: PropTypes.func,
};

export default DwollaCreateFundingSourceForm;
