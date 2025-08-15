import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Button, FormattedNumber, Icon, OverlineLabel, Wizard } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToPennies } from "@core/ui-legacy/utils";

const { DialogFooter } = Wizard;

const StyledOverlineLabel = styled(OverlineLabel)`
  margin-bottom: 0.875rem;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const BackButton = styled.button`
  color: ${Colors.midnight};
`;

const ManualDepositConfirmation = (props) => {
  const { onCancel, previousStep, onSuccess, data } = props;

  const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };
  const styleText = {
    fontSize: "0.875rem",
    fontWeight: "normal",
    color: Colors.midnight,
  };

  const amount = convertToPennies(data.amount);

  const handleMakeDeposit = (depositAmountToMFA) => {
    depositAmountToMFA({
      variables: {
        id: data.account.key,
        amount,
      },
    });
  };
  return (
    <Mutation
      mutation={DEPOSIT_AMOUNT_TO_MFA}
      onCompleted={() => {
        if (onSuccess) {
          onSuccess(amount);
        }
      }}
    >
      {(depositAmountToMFA, { loading, error }) => (
        <>
          <p>Please review your selections.</p>
          {error && (
            <AlertStyled
              message={
                <>
                  <FormattedNumber value={data.amount} transform={null} /> could not be deposited.
                  Please try again.
                </>
              }
              type="error"
              showIcon
            />
          )}
          <StyledOverlineLabel
            label="Amount"
            text={<FormattedNumber value={data.amount} transform={null} />}
            styleLabel={styleLabel}
            styleText={styleText}
          />
          <StyledOverlineLabel
            label="Account to transfer from"
            text={data.account.label}
            styleLabel={styleLabel}
            styleText={styleText}
          />
          <DialogFooter
            hasBackBtn
            items={[
              <BackButton
                id="back-btn"
                key="back-btn"
                onClick={() =>
                  previousStep({
                    ...data,
                  })
                }
                styling={{ marginRight: "auto" }}
              >
                <Icon type="left" />
                Back
              </BackButton>,
              <Button id="cancel-btn" type="cancel" onClick={onCancel}>
                Cancel
              </Button>,
              <Button
                id="submit-btn"
                key="submit-btn"
                type="primary"
                loading={loading}
                onClick={() => handleMakeDeposit(depositAmountToMFA)}
              >
                Make deposit
              </Button>,
            ]}
          />
        </>
      )}
    </Mutation>
  );
};

ManualDepositConfirmation.propTypes = {
  data: PropTypes.any,
  onCancel: PropTypes.func,
  previousStep: PropTypes.func,
  onSuccess: PropTypes.func,
};

const DEPOSIT_AMOUNT_TO_MFA = gql`
  mutation depositAmountToMFA($id: ID!, $amount: Int!) {
    depositAmountToMFA(id: $id, amount: $amount) {
      ID
    }
  }
`;

export default ManualDepositConfirmation;
