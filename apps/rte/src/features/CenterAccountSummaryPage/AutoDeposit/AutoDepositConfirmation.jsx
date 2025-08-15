import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Button, FormattedNumber, Icon, OverlineLabel, Wizard } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToPennies } from "@core/ui-legacy/utils";

import Link from "../../../components/Link";
import { AUTO_DEPOSIT_FRAGMENT } from "../../../services/graphql/fragments";
import { GET_AUTO_DEPOSITS } from "../../../services/graphql/queries";

const { DialogFooter } = Wizard;

const SETUP_AUTO_DEPOSIT = gql`
  mutation createAutoDepositToMFA($input: AutoDepositToMFAInput!) {
    createAutoDepositToMFA(input: $input) {
      ...AutoDepositFragment
    }
  }
  ${AUTO_DEPOSIT_FRAGMENT}
`;

const UPDATE_AUTO_DEPOSIT = gql`
  mutation updateAutoDepositToMFA($id: ID!, $thresholdAmount: Int!) {
    updateAutoDepositToMFA(id: $id, thresholdAmount: $thresholdAmount) {
      ...AutoDepositFragment
    }
  }
  ${AUTO_DEPOSIT_FRAGMENT}
`;

const StyledOverlineLabel = styled(OverlineLabel)`
  margin-bottom: 0.875rem;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const BackButton = styled(Link)`
  color: ${Colors.midnight};
`;

const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };
const styleText = {
  fontSize: "0.875rem",
  fontWeight: "normal",
  color: Colors.midnight,
};

const AutoDepositConfirmation = ({ onCancel, previousStep, onSuccess, data, newAutoDeposit }) => {
  const thresholdAmount = convertToPennies(data.thresholdAmount);

  const [createAutoDepositToMFA, { loading: isCreating, error: createAutoDepositError }] =
    useMutation(SETUP_AUTO_DEPOSIT, {
      variables: {
        input: {
          fromBankAccountID: data.account.key,
          thresholdAmount,
        },
      },
      update: (proxy, { data: newAutoDepositData }) => {
        const result = proxy.readQuery({ query: GET_AUTO_DEPOSITS });
        result.autoDeposits.push(newAutoDepositData.createAutoDepositToMFA);
        proxy.writeQuery({
          query: GET_AUTO_DEPOSITS,
          data: { autoDeposits: result.autoDeposits },
        });
      },
    });
  const [updateAutoDepositToMFA, { loading: isUpdating, error: updateAutoDepositError }] =
    useMutation(UPDATE_AUTO_DEPOSIT, {
      variables: {
        id: data.id,
        thresholdAmount,
      },
    });

  const handleCreateAutoDeposit = () => {
    createAutoDepositToMFA().then((result) => {
      if (onSuccess) {
        onSuccess(result.data.createAutoDepositToMFA.thresholdAmount, "create");
      }
    });
  };

  const handleUpdateAutoDeposit = () => {
    updateAutoDepositToMFA().then((result) => {
      if (onSuccess) {
        onSuccess(result.data.updateAutoDepositToMFA.thresholdAmount, "edit");
      }
    });
  };

  if (!data) return null;

  return (
    <>
      <p>Please review your selections.</p>
      {(createAutoDepositError || updateAutoDepositError) && (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      )}
      <StyledOverlineLabel
        label="Target account balance"
        text={<FormattedNumber value={data.thresholdAmount} transform={null} />}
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
                thresholdAmount,
                fromBankAccountID: data.account.key,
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
            loading={isCreating || isUpdating}
            onClick={newAutoDeposit ? handleCreateAutoDeposit : handleUpdateAutoDeposit}
          >
            Setup Auto-deposit
          </Button>,
        ]}
      />
    </>
  );
};

AutoDepositConfirmation.propTypes = {
  data: PropTypes.any,
  newAutoDeposit: PropTypes.bool,
  onCancel: PropTypes.func,
  previousStep: PropTypes.func,
  onSuccess: PropTypes.func,
};

export default AutoDepositConfirmation;
