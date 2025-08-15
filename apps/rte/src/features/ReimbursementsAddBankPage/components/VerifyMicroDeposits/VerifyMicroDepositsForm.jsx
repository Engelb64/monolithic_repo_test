import { useState } from "react";
import { capitalize } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Actions, Button, Form, Input, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { VERIFY_DWOLLA_MICRO_DEPOSITS } from "../../../../services/graphql/mutations";
import API from "../../../../services/rest/api";

const ActionsWrapper = styled.div`
  padding-top: 2rem;

  ${media.lessThan("medium")`
    position: fixed !important;
    right: 0;
    bottom: 0;
    background: ${Colors.white};
    padding: 2rem 1.5rem;
    width: 100%;
  `};
`;

const ActionsStyled = styled(Actions)`
  justify-content: flex-end;
  ${media.lessThan("medium")`
    position: relative;
    float: right;
  `};
`;

const ErrorMessage = styled.div`
  color: ${Colors.danger_red};
  margin-bottom: 0.5rem;
`;

const Description = styled.div`
  margin-bottom: 0.5rem;
`;

const StyledForm = styled(Form)`
  .ant-input-number {
    width: 18.75rem !important;
  }

  .ant-form-item-label {
    font-weight: 600;
  }

  .ant-form-item {
    margin-bottom: 0 !important;
  }

  .ant-form-item-label .ant-form-item-required::after {
    content: "";
  }

  .has-error {
    .ant-input-group-addon {
      color: ${Colors.midnight};
    }
  }
`;

const VerifyMicroDepositsForm = ({ form, onClose, onSuccess, onBlocked, bankAccountInfo }) => {
  const [showError, setShowError] = useState(false);
  const { id, bankName } = bankAccountInfo;

  const validationErrorMessage = `Invalid amounts. Please review the two deposited amounts and try
  again.`;

  const [verifyMicroDeposits, { loading: isVerifyMicroDepositsLoading }] = useMutation(
    VERIFY_DWOLLA_MICRO_DEPOSITS,
    {
      onCompleted: (data) => {
        const { code } = data.verifyDwollaMicroDeposits;
        switch (code) {
          case "ValidationError":
            setShowError(true);
            break;
          case "OK":
            setShowError(false);
            onSuccess();
            break;
          case "InvalidResourceState":
            onBlocked();
            break;
          default:
            setShowError(true);
            break;
        }
      },
    },
  );

  const getActions = () => [
    <Button
      id="verify-dwolla-micro-deposits-cancel-btn"
      key="verify-dwolla-micro-deposits-cancel-btn"
      type="quaternary"
      size="large"
      onClick={onClose}
    >
      Cancel
    </Button>,
    <Button
      loading={isVerifyMicroDepositsLoading}
      id="verify-dwolla-micro-deposits-btn"
      key="verify-dwolla-micro-deposits-btn"
      type="primary"
      size="large"
      htmlType="submit"
    >
      {isVerifyMicroDepositsLoading ? "Verifying" : "Verify"}
    </Button>,
  ];

  const handleSubmit = (e) => {
    setShowError(false); // clear validation errors
    e.preventDefault();

    form.validateFields(async (err, input) => {
      if (!err) {
        try {
          await verifyMicroDeposits({
            variables: {
              fundingSourceID: id,
              amount1: `0.${String(input.amount1)}`,
              amount2: `0.${String(input.amount2)}`,
            },
          });
        } catch (err) {
          API.logError(API.LogLevel.error, {
            message: "verifyDwollaMicroDeposits GraphQL error",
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
        }
      }
    });
  };

  return (
    <StyledForm onSubmit={handleSubmit}>
      <Description>
        {`Please enter the two micro-deposit amounts made in your "${capitalize(bankName)}"
        account. Do not guess the amounts.`}
      </Description>
      {showError && <ErrorMessage>{validationErrorMessage}</ErrorMessage>}
      <Form.Field
        as={Input}
        options={{
          id: "amount1",
          rules: [
            {
              required: true,
              message: "Amount #1 is required.",
            },
            {
              pattern: /^\d+$/,
              message: "Only numbers are accepted.",
            },
          ],
        }}
        item={{
          label: "Amount #1",
          form,
          validateStatus: showError || form.getFieldError("amount1") ? "error" : null,
        }}
        element={{
          name: "amount1",
          size: "large",
          placeholder: "00",
          maxLength: 2,
          addonBefore: `$0.`,
        }}
      />
      <Form.Field
        as={Input}
        options={{
          id: "amount2",
          rules: [
            {
              required: true,
              message: "Amount #2 is required.",
            },
            {
              pattern: /^\d+$/,
              message: "Only numbers are accepted.",
            },
          ],
        }}
        item={{
          label: "Amount #2",
          form,
          validateStatus: showError || form.getFieldError("amount2") ? "error" : null,
        }}
        element={{
          name: "amount2",
          size: "large",
          placeholder: "00",
          maxLength: 2,
          addonBefore: `$0.`,
        }}
      />

      <ActionsWrapper>
        <ActionsStyled items={getActions(onClose, isVerifyMicroDepositsLoading)} />
      </ActionsWrapper>
    </StyledForm>
  );
};

VerifyMicroDepositsForm.propTypes = {
  form: PropTypes.object,
  onClose: PropTypes.func,
  onSuccess: PropTypes.func,
  onBlocked: PropTypes.func,
  bankAccountInfo: PropTypes.shape({
    id: PropTypes.string,
    bankName: PropTypes.string,
  }),
};

export default Form.create({})(VerifyMicroDepositsForm);
