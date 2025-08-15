import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Button, Checkbox, Heading, Modal, Notifier } from "@core/ui-legacy";

import { environment } from "../../../metrics";
import {
  ATTACH_DWOLLA_CUSTOMER_TO_USER,
  CREATE_DWOLLA_CUSTOMER,
} from "../../../services/graphql/mutations";
import DwollaCreateFundingSourceForm from "./DwollaCreateFundingSourceForm";

const Wrapper = styled.div.attrs({
  id: "add-bank-account-modal-wrapper",
})`
  height: 100%;
  min-height: 6.25rem;
`;

const StyledModal = styled(Modal)`
  width: 34.25rem !important;

  ${media.lessThan("medium")`
    width: 100% !important;
 `};

  .ant-modal-close {
    visibility: visible !important;
  }

  .ant-modal-content {
    width: 100%;

    ${media.lessThan("medium")`
      width: 100% !important;
      height: 100% !important;
    `};
  }

  .ant-modal-body {
    padding: 0 1.5rem 1.5rem !important;
    height: 100% !important;
  }

  input {
    width: 55%;
  }
`;

const Description = styled.p`
  padding-bottom: 0.5rem;
  margin: 0;
`;

const TermsOfServiceAgreeForm = styled.div`
  display: flex;
  flex-direction: column;
  padding: 1.5rem;

  h5 {
    padding-bottom: 1.5rem;
  }

  ${media.lessThan("medium")`
    height: 100%;
 `};
`;

const TermsOfServiceCheckbox = styled.span`
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 1.5rem;

  a {
    text-decoration: underline;
    color: blue;
  }

  span {
    text-align: left;
  }
`;

const TermsOfServiceButton = styled(Button)`
  align-self: flex-end;

  ${media.lessThan("medium")`
    width: 100% !important;
    margin-top: auto;
 `};
`;

const TermsOfServiceCheckboxLabel = styled.span`
  text-align: left;
  padding-left: 0.625rem;
`;

const AddBankAccountModal = ({
  authUser,
  customerID,
  isBusinessAccount,
  setCustomerID,
  refetchBankAccounts,
  successHandler,
  errorHandler,
  onClose,
}) => {
  const [agreedTermsOfService, setAgreedTermsOfService] = useState(false);
  const modalText = isBusinessAccount
    ? "Please ensure the bank you are adding is a business account which is intended to send funds. In 1-3 business days, we’ll make two small deposits (each less than $1) into the account you provide. Please note the amounts and return to this page in order to finish verifying your account."
    : "Please provide your bank or credit union account details. In 1-3 business days, we’ll make two small deposits into the account you provide. Please note the amounts and return to this page in order to finish verifying your account.";

  const [createDwollaCustomer, { loading: isCreateCustomerLoading }] =
    useMutation(CREATE_DWOLLA_CUSTOMER);

  const [attachDwollaCustomerToUser] = useMutation(ATTACH_DWOLLA_CUSTOMER_TO_USER, {
    onCompleted: () => {
      refetchBankAccounts();
    },
  });

  const aliasEmail = (email) => {
    const [login, domain] = email.split("@");
    const uniqueNum = Date.now().toString().slice(-8);
    const orgIDAlias = authUser.organization.ID.replace(/-/g, "");

    if (environment() === "prod") {
      return `${login}+center-spender${orgIDAlias}@${domain}`;
    }
    // Unique email for developing and testing with Dwolla Sandbox
    return `${login}_${uniqueNum}@${domain}`;
  };

  const handleTermsOfServiceAgree = async () => {
    const { firstName, lastName } = authUser;
    try {
      await createDwollaCustomer({
        variables: {
          firstName,
          lastName,
          email: aliasEmail(authUser.loginID),
          type: "unverified",
        },
      }).then(async (resp) => {
        setCustomerID(resp.data.createDwollaCustomer?.customerID);
        await attachDwollaCustomerToUser({
          variables: {
            userID: authUser.ID,
            customerID: resp.data.createDwollaCustomer?.customerID,
          },
        });
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Failed to register user with Dwolla",
        description: "Something went wrong. Please refresh the page and try again.",
        duration: 0,
      });
    }
  };

  return (
    <StyledModal footer={null} onCancel={onClose} title="Add bank account" visible>
      <Wrapper>
        <Description>{modalText}</Description>
        {customerID !== null && (
          <DwollaCreateFundingSourceForm
            customerID={customerID}
            successHandler={successHandler}
            errorHandler={errorHandler}
          />
        )}
        {customerID === null && (
          <TermsOfServiceAgreeForm>
            <Heading as="h5">Terms and Conditions</Heading>
            <TermsOfServiceCheckbox
              id="terms-of-service-checkbox"
              checked={agreedTermsOfService}
              onChange={() => setAgreedTermsOfService(!agreedTermsOfService)}
            >
              <Checkbox />
              <TermsOfServiceCheckboxLabel>
                By checking this box you agree to our{" "}
                <a href="https://getcenter.com/legal" target="_blank" rel="noopener noreferrer">
                  Service Terms & Conditions, Terms of Use,
                </a>{" "}
                and{" "}
                <a href="https://getcenter.com/legal" target="_blank" rel="noopener noreferrer">
                  Privacy Policy
                </a>{" "}
                as well as our Vendor{" "}
                <a
                  href="https://www.dwolla.com/legal/tos/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Dwolla&apos;s Terms of Service
                </a>{" "}
                and{" "}
                <a
                  href="https://www.dwolla.com/legal/privacy/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Privacy Policy
                </a>
                .
              </TermsOfServiceCheckboxLabel>
            </TermsOfServiceCheckbox>
            <TermsOfServiceButton
              id="terms-of-service-agree-button"
              type="primary"
              size="small"
              onClick={handleTermsOfServiceAgree}
              disabled={!agreedTermsOfService}
              loading={isCreateCustomerLoading}
            >
              Agree &amp; Continue
            </TermsOfServiceButton>
          </TermsOfServiceAgreeForm>
        )}
      </Wrapper>
    </StyledModal>
  );
};

AddBankAccountModal.propTypes = {
  authUser: PropTypes.object.isRequired,
  customerID: PropTypes.string.isRequired,
  isBusinessAccount: PropTypes.bool.isRequired,
  setCustomerID: PropTypes.func.isRequired,
  refetchBankAccounts: PropTypes.func.isRequired,
  successHandler: PropTypes.func.isRequired,
  errorHandler: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default AddBankAccountModal;
