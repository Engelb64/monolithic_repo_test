import PropTypes from "prop-types";

import { useDwollaDropin } from "../../../../common/useDwollaDropin";
import { environment } from "../../../../metrics";

export default function DwollaVerifyBusinessForm({
  orgID,
  customerID,
  dwollaCustomer,
  emailAddressOfSelectedUser,
  successHandler,
  errorHandler,
}) {
  const [status] = useDwollaDropin({
    styles: "/external-stylesheets/dwolla-business-vcr.css",
    success: successHandler,
    error: errorHandler,
  });

  const aliasEmail = (email) => {
    const [login, domain] = email.split("@");
    const uniqueNum = Date.now().toString().slice(-8);
    const orgIDAlias = orgID.replace(/-/g, "");

    if (environment() === "prod") {
      return `${login}+centerbiz${orgIDAlias}@${domain}`;
    }

    // Unique email for developing and testing with Dwolla Sandbox
    return `${login}_${uniqueNum}@${domain}`;
  };

  return (
    <>
      {status === "ready" && (
        <dwolla-business-vcr
          terms="https://getcenter.com/legal#centercardspendmanagementservicestermsandconditions"
          privacy="https://getcenter.com/legal#privacypolicy"
          customerId={customerID}
          correlationId={
            dwollaCustomer?.correlationId ||
            (environment() === "prod" ? `${orgID}..` : `${orgID}..${Date.now()}`) // Unique correlationId for dev and test
          }
          email={aliasEmail(emailAddressOfSelectedUser)}
        />
      )}
    </>
  );
}

DwollaVerifyBusinessForm.propTypes = {
  orgID: PropTypes.string,
  customerID: PropTypes.string,
  dwollaCustomer: PropTypes.object,
  emailAddressOfSelectedUser: PropTypes.string,
  successHandler: PropTypes.func,
  errorHandler: PropTypes.func,
};
