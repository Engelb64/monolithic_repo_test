import PropTypes from "prop-types";

import { useDwollaDropin } from "../../../../common/useDwollaDropin";

export default function DwollaBeneficialOwnersForm({ customerID, successHandler, errorHandler }) {
  const [status] = useDwollaDropin({
    styles: "/external-stylesheets/dwolla-beneficial-owners.css",
    success: successHandler,
    error: errorHandler,
  });

  return <>{status === "ready" && <dwolla-beneficial-owners customerId={customerID} />}</>;
}

DwollaBeneficialOwnersForm.propTypes = {
  customerID: PropTypes.string,
  successHandler: PropTypes.func,
  errorHandler: PropTypes.func,
};
