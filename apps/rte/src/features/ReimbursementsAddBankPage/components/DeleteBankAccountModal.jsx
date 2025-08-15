import { capitalize } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import {
  DELETE_DWOLLA_FUNDING_SOURCE,
  REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG,
} from "../../../services/graphql/mutations";
import API from "../../../services/rest/api";

const StyledModal = styled(Modal)`
  width: 30.2rem;

  .ant-modal-title {
    font-size: 1.125rem;
  }

  .ant-modal-body {
    font-size: 1rem;
  }

  .ant-modal-content {
    ${media.lessThan("medium")`
      width: 100% !important;
      height: 100% !important;
    `};
  }

  .ant-modal-footer {
    ${media.lessThan("medium")`
       position: fixed !important;
       bottom: 0 !important;
       right: 0 !important;
       border-top: 0 !important;
    `};
  }
`;

const DeleteBankAccountModal = ({
  bankAccountInfo,
  isDirectPolicyEnabled,
  isPolicyView,
  orgID,
  refetchBankAccounts,
  refetchOrgDwollaCustomerInfo,
  setIsDeleteBankAccountModalOpen,
}) => {
  const { id, bankName, status } = bankAccountInfo;

  const [removeFundingSourceFromOrg, { loading: isRemoveFundingSourceFromOrgLoading }] =
    useMutation(REMOVE_DWOLLA_FUNDING_SOURCE_FROM_ORG, {
      onCompleted: async () => {
        Notifier.notification({
          type: "success",
          message: "Account Deleted",
          description: `"${capitalize(bankName)}" has been deleted`,
        });

        refetchBankAccounts();
        refetchOrgDwollaCustomerInfo();
      },
      onError: (err) => {
        API.logError(API.LogLevel.error, {
          message: "removeFundingSourceFromOrg GraphQL error",
          details: {
            error: err,
          },
        });
      },
    });

  const [deleteAccount, { loading: isDeleteAccountLoading }] = useMutation(
    DELETE_DWOLLA_FUNDING_SOURCE,
    {
      onCompleted: async () => {
        Notifier.notification({
          type: "success",
          message: "Account Deleted",
          description: `"${capitalize(bankName)}" has been deleted`,
        });
        refetchBankAccounts();
      },
    },
  );

  const isLoading = isDeleteAccountLoading || isRemoveFundingSourceFromOrgLoading;

  const handleCancel = () => {
    setIsDeleteBankAccountModalOpen(false);
  };

  const handleDelete = async () => {
    try {
      await (isPolicyView && status === "verified"
        ? removeFundingSourceFromOrg({
            variables: {
              orgID,
              fundingSourceID: id,
            },
          })
        : deleteAccount({
            variables: {
              fundingSourceID: id,
            },
          }));
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "deleteDwollaFundingSource GraphQL error",
        details: {
          error: err,
        },
      });
      Notifier.notification({
        type: "error",
        message: "Failed to delete account",
        description: `Error with deleting
          "${capitalize(bankName)}". Please refresh the page and try again.`,
        duration: 0,
      });
    } finally {
      setIsDeleteBankAccountModalOpen(false);
    }
  };

  return (
    <StyledModal
      title="Are you sure that you want to delete this account?"
      visible
      okText="Delete"
      onOk={handleDelete}
      onCancel={handleCancel}
      okButtonProps={{
        id: "delete-bank-account-modal-confirm-btn",
        type: "quaternary",
        loading: isLoading,
        style: {
          color: Colors.danger_red,
          backgroundColor: Colors.fog_gray,
        },
      }}
      cancelButtonProps={{
        id: "delete-bank-account-modal-cancel-btn",
        type: "quaternary",
        style: {
          color: Colors.midnight,
          backgroundColor: Colors.fog_gray,
        },
      }}
    >
      {!isDirectPolicyEnabled && (
        <p>{`"${capitalize(bankName)}" will be deleted from CenterCard`}</p>
      )}

      {isDirectPolicyEnabled && (
        <p>
          {"The direct policy needs a verified bank account to function. " +
            "Deleting this account will default the reimbursement policy to be the indirect policy. " +
            "Any ACH payments in progress will be processed."}
        </p>
      )}
    </StyledModal>
  );
};

DeleteBankAccountModal.propTypes = {
  bankAccountInfo: PropTypes.object.isRequired,
  setIsDeleteBankAccountModalOpen: PropTypes.func.isRequired,
  refetchBankAccounts: PropTypes.func.isRequired,
  isDirectPolicyEnabled: PropTypes.bool.isRequired,
  refetchOrgDwollaCustomerInfo: PropTypes.func.isRequired,
  isPolicyView: PropTypes.bool.isRequired,
  orgID: PropTypes.string.isRequired,
};

export default DeleteBankAccountModal;
