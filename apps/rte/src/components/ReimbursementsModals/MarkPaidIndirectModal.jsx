import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Modal, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars } from "@core/ui-legacy/utils";

import { UPDATE_DWOLLA_TRANSFER } from "../../services/graphql/mutations";
import { GET_TRANSFER_FOR_PAYMENT } from "../../services/graphql/queries";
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

export const MarkPaidIndirectModal = ({ onClose, userName, transferID, refetchExpense }) => {
  const { data: transferInfo, loading: transferInfoLoading } = useQuery(GET_TRANSFER_FOR_PAYMENT, {
    variables: { transferID },
    fetchPolicy: "network-only",
  });
  const [updateDwollaTransfer] = useMutation(UPDATE_DWOLLA_TRANSFER);

  return (
    <StyledModal
      title="Are you sure you want to mark as ‘paid-indirect’?"
      visible
      onCancel={onClose}
      cancelText="Close"
      onOk={async () => {
        try {
          await updateDwollaTransfer({
            variables: {
              transferID: transferInfo?.dwollaTransferForPayment?.ID,
              transferStatus: "Paid - Indirect",
            },
          }).then(() => {
            onClose();
            refetchExpense();
          });
        } catch (err) {
          API.logError(API.LogLevel.error, {
            message: "GraphQL error in updateDwollaTransfer mutation",
            details: {
              error: err,
            },
          });
        }
      }}
      okText="Mark ‘Paid - Indirect’"
      confirmLoading={transferInfoLoading}
    >
      {transferInfoLoading ? (
        <SkeletonStyled active paragraph={{ rows: 2 }} title={false} />
      ) : (
        <p>
          {transferInfo?.dwollaTransferForPayment &&
            `${userName} has ${
              transferInfo?.dwollaTransferForPayment?.expenses.length
            } expenses with payment error statuses totaling $${convertToDollars(
              transferInfo?.dwollaTransferForPayment?.totalAmount,
            )}. All ${
              transferInfo?.dwollaTransferForPayment?.expenses.length
            } expenses will be marked as ‘paid-indirect’ and will not be reimbursed by way of an ACH transfer through Center. `}
        </p>
      )}
    </StyledModal>
  );
};

MarkPaidIndirectModal.propTypes = {
  onClose: PropTypes.func,
  userName: PropTypes.string,
  transferID: PropTypes.string,
  refetchExpense: PropTypes.func,
};
