import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars } from "@core/ui-legacy/utils";

import { FINALIZE_RETRY_DWOLLA_TRANSFER } from "../../services/graphql/mutations";
import { DWOLLA_INITIATE_RETRY_TRANSFER } from "../../services/graphql/queries";
import API from "../../services/rest/api";

const StyledModal = styled(Modal)`
  width: 36.75rem !important;
  height: 25.75rem !important;

  .ant-modal-header {
    padding: 1.5rem 1.5rem 0;
  }

  .ant-modal-title {
    font-size: 1.125rem !important;
    padding: 0 !important;
  }

  .ant-modal-content {
    ${media.lessThan("medium")`
      width: 100% !important;
      height: fit-content !important;
    `};
  }

  .ant-modal-body {
    font-size: 1rem !important;
    margin-top: 0.5rem;
    margin-bottom: 2.5rem;

    > p {
      margin-bottom: 0;
    }
  }

  .ant-modal-footer {
    padding: 0 1.5rem 1.5rem !important;

    .ant-btn:first-child {
      background-color: ${Colors.fog_gray};
    }

    ${media.lessThan("medium")`
       position: relative !important;
       border-top: 0 !important;
    `};
  }
`;

const SkeletonStyled = styled(Skeleton)`
  height: 4rem;
`;

export const RetryPaymentModal = ({ onClose, userName, transferID, refetchExpense }) => {
  const {
    data,
    loading: dwollaInitiateRetryTransferLoading,
    error: dwollaInitiateRetryTransferError,
  } = useQuery(DWOLLA_INITIATE_RETRY_TRANSFER, {
    variables: { transferID },
    fetchPolicy: "network-only",
  });

  const [finalizeRetryDwollaTransfer] = useMutation(FINALIZE_RETRY_DWOLLA_TRANSFER);

  return (
    <StyledModal
      title="Are you sure you want to retry payment?"
      visible
      onCancel={onClose}
      cancelText="Close"
      onOk={async () => {
        try {
          await finalizeRetryDwollaTransfer({
            variables: {
              transferID: data?.dwollaInitiateRetryTransfer.ID,
            },
          }).then(() => {
            onClose();
            refetchExpense();
          });
        } catch (err) {
          API.logError(API.LogLevel.error, {
            message: "GraphQL error in finalizeRetryDwollaTransfer mutation",
            details: {
              error: err,
            },
          });
        }
      }}
      okText="Retry payment"
      okButtonProps={{
        disabled: !!dwollaInitiateRetryTransferError,
      }}
      confirmLoading={dwollaInitiateRetryTransferLoading}
    >
      {dwollaInitiateRetryTransferLoading ? (
        <SkeletonStyled active paragraph={{ rows: 2 }} title={false} />
      ) : (
        <>
          <p>
            {data?.dwollaInitiateRetryTransfer &&
              `${userName} has ${
                data?.dwollaInitiateRetryTransfer?.expenses.length
              } expenses with payment error statuses totaling $${convertToDollars(
                data?.dwollaInitiateRetryTransfer?.totalAmount,
              )}. Payment for all ${
                data?.dwollaInitiateRetryTransfer?.expenses.length
              } expenses will be retried on the next processing window. `}
          </p>
          <p>
            {dwollaInitiateRetryTransferError &&
              "An error occurred. Please ensure the spender has a verified bank account and try again."}
          </p>
        </>
      )}
    </StyledModal>
  );
};

RetryPaymentModal.propTypes = {
  onClose: PropTypes.func,
  userName: PropTypes.string,
  transferID: PropTypes.string,
  refetchExpense: PropTypes.func,
};
