import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal, Notifier } from "@core/ui-legacy";

import { ATTACH_DWOLLA_CUSTOMER_TO_ORG } from "../../../../services/graphql/mutations";
import API from "../../../../services/rest/api";
import DwollaBeneficialOwnersForm from "./DwollaBeneficialOwnersForm";
import DwollaVerifyBusinessForm from "./DwollaVerifyBusinessForm";
import SelectUserForNotificationsForm from "./SelectUserForNotificationsForm";

const StyledModal = styled(Modal)`
  width: 33rem !important;

  ${media.lessThan("medium")`
    width: 100% !important;
 `};

  .ant-modal-close {
    visibility: visible !important;
  }

  .ant-modal-content {
    width: 105%;

    ${media.lessThan("medium")`
      width: 100% !important;
      height: fit-content !important;
    `};
  }

  .ant-modal-header {
    padding: 1.5rem 1.5rem 0.5rem !important;
    ${media.lessThan("medium")`
      margin-top: 7.875rem;
    `};
  }

  .ant-modal-body {
    display: inline-block;
    width: 100%;
    padding: 0 1.5rem 1.5rem !important;
  }

  .ant-modal-title {
    text-align: center;
    margin-top: 1.313rem;
  }

  .ant-modal-footer {
    padding-top: 0 !important;

    ${media.lessThan("medium")`
    width: 100% !important;
    position: fixed !important;
    bottom: auto !important;
    border-top: none !important;
    `};
  }

  dwolla-business-vcr {
    text-align: center;
  }

  dwolla-beneficial-owners {
    text-align: center;
  }
`;

const VerifyBusinessModal = ({
  orgID,
  dwollaCustomer,
  setCustomerID,
  customerID,
  showBeneficialOwners,
  setShowBeneficialOwners,
  refetchDwollaCustomer,
  onClose,
}) => {
  const [showSelectUserForNotificationsForm, setShowSelectUserForNotificationsForm] = useState(
    customerID === null,
  );
  const [emailAddressOfSelectedUser, setEmailAddressOfSelectedUser] = useState("");

  const [attachDwollaCustomerToOrg] = useMutation(ATTACH_DWOLLA_CUSTOMER_TO_ORG, {
    onCompleted: () => {
      if (customerID !== null) {
        refetchDwollaCustomer({
          variables: {
            customerID,
          },
        });
      }
    },
    onError: (err) => {
      API.logError(API.LogLevel.error, {
        message: "attachDwollaCustomerToOrg GraphQL error",
        details: {
          error: err,
        },
      });
    },
  });

  const getModalTitle = () => {
    if (showSelectUserForNotificationsForm) {
      return "Select the user verifying the business";
    }

    if (showBeneficialOwners) {
      return "Beneficial Owners";
    }

    return "Create a business verified customer record";
  };

  const onContinueForSelectUserForm = (selectedUser) => {
    // hide the user select form and grab the associated email
    // address of the user when continue button is pressed
    setShowSelectUserForNotificationsForm(false);
    setEmailAddressOfSelectedUser(selectedUser.emailAddress);
  };

  return (
    <StyledModal
      title={getModalTitle()}
      visible
      footer={null}
      onCancel={onClose}
      maskClosable={false}
    >
      {showSelectUserForNotificationsForm && customerID === null && (
        <SelectUserForNotificationsForm
          show={showSelectUserForNotificationsForm}
          onContinue={onContinueForSelectUserForm}
        />
      )}
      {!showSelectUserForNotificationsForm && (customerID === null || !showBeneficialOwners) && (
        <DwollaVerifyBusinessForm
          orgID={orgID}
          dwollaCustomer={dwollaCustomer}
          customerID={customerID}
          emailAddressOfSelectedUser={emailAddressOfSelectedUser}
          successHandler={async (res) => {
            // Note - dwolla processes all form flows (success/fail) through success callback
            const href = res.response?.location?.split("/");
            if (href) {
              if (href.at(-2) === "customers") {
                const parsedCustomerID = href.at(-1);
                if (parsedCustomerID !== null && customerID === null) {
                  setCustomerID(parsedCustomerID); // set customerID for the first time if we don't already have one
                  await attachDwollaCustomerToOrg({
                    variables: {
                      orgID,
                      customerID: parsedCustomerID,
                    },
                  });
                }
              } else if (href.at(-2) === "documents") {
                // Wait 1 second before refetching so dwolla has time to update things on their end
                setTimeout(refetchDwollaCustomer, 1000);
              }
            }
          }}
          errorHandler={(err) => {
            API.logError(API.LogLevel.error, {
              message: "Error in DwollaVerifyBusinessForm",
              details: {
                error: err,
              },
            });
            Notifier.notification({
              type: "error",
              message: "Network Error",
              description: `Network Error. Please refresh page and try again.`,
              duration: 0,
            });
          }}
        />
      )}
      {!showSelectUserForNotificationsForm && customerID && showBeneficialOwners && (
        <DwollaBeneficialOwnersForm
          customerID={customerID}
          successHandler={async (data) => {
            if (data?.response?.status === "certified") {
              setShowBeneficialOwners(false);
            }
          }}
          errorHandler={(err) => {
            API.logError(API.LogLevel.error, {
              message: "Error in DwollaBeneficialOwnersForm",
              details: {
                error: err,
              },
            });
            Notifier.notification({
              type: "error",
              message: "Network Error",
              description: `Network Error. Please refresh page and try again.`,
              duration: 0,
            });
          }}
        />
      )}
    </StyledModal>
  );
};

VerifyBusinessModal.propTypes = {
  orgID: PropTypes.string,
  dwollaCustomer: PropTypes.object,
  customerID: PropTypes.string,
  setCustomerID: PropTypes.func,
  showBeneficialOwners: PropTypes.bool,
  setShowBeneficialOwners: PropTypes.func,
  refetchDwollaCustomer: PropTypes.func,
  onClose: PropTypes.func,
};

export default VerifyBusinessModal;
