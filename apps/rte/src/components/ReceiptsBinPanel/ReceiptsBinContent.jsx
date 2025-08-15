import { useContext, useMemo, useState } from "react";
import _groupBy from "lodash/groupBy";
import _map from "lodash/map";
import moment from "moment-timezone";
import PromiseAllSettled from "promise.allsettled";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import { withRouter } from "react-router-dom";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { Divider, Heading, Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import useExpenseReceipts from "../../common/useExpenseReceipts";
import useReceiptsBin from "../../common/useReceiptsBin";
import { GET_EXPENSE } from "../../services/graphql/queries";
import { sortData } from "../../utils";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { ApproverStatus, ExpenseStatuses } from "../../utils/expense";
import ReceiptNoReceiptPlaceholder from "../Expenses/ReceiptNoReceiptPlaceholder";
import SimpleButton from "../SimpleButton";
import ReceiptBinActionBar from "./ReceiptBinActionBar";
import ReceiptsBinPreview from "./ReceiptsBinPreview";
import ReceiptViewModal from "./ReceiptViewModal";

const ReceiptLoader = styled(Spin)`
  width: 100%;
  margin-top: 1rem !important;
`;

const ReceiptsScrollable = styled.div`
  height: 100%;
  flex-grow: 1;
  overflow: hidden scroll;
`;

const HeadingStyled = styled(Heading)`
  color: ${Colors.monumental};
  font-weight: normal;
`;

const DividerStyled = styled(Divider)`
  margin-left: -50% !important;
  margin-top: 16px !important;
  width: 200% !important;
`;

const ChooseFileButton = styled(SimpleButton)`
  color: ${Colors.link_blue};
  display: inline;

  &:hover {
    opacity: 0.8;
  }
`;

const ReceiptBinActionBarStyled = styled(ReceiptBinActionBar)`
  margin: 0 -2.5rem;
  padding: 1rem 2.5rem;
`;

const ReceiptsBinContent = ({ match, openFileDialog, delegateOf }) => {
  const { id: expenseId } = match.params;
  const [selectedReceipts, setSelectedReceipts] = useState([]);
  const [activeReceiptId, setActiveReceiptId] = useState(null);
  const [isDeletingReceipts, setIsDeletingReceipts] = useState(false);
  const [showReceiptViewModal, setShowReceiptViewModal] = useState(null);
  const authUser = useContext(AuthUserContext);
  const { ID: authUserID } = authUser;

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  // manage receipts of expense
  const { loading: isUpdatingExpenseReceipts, attachReceipts } = useExpenseReceipts({
    expenseId,
    delegateOf,
  });

  // manage receipts in bin
  const { receipts, isReceiptsLoading, error, deleteReceipt, removeReceiptsFromCache } =
    useReceiptsBin({ delegateOf });

  const { data: { expense } = {} } = useQuery(GET_EXPENSE, {
    variables: {
      id: expenseId,
      delegateOf,
    },
    fetchPolicy: "cache-and-network",
    skip: !expenseId,
  });

  const isAttachEnabled = useMemo(() => {
    const allowedExpenseStatuses = [
      ExpenseStatuses.Unsubmitted,
      ExpenseStatuses.PendingSettlement,
      ExpenseStatuses.ReadyToSubmit,
    ];

    if (expense) {
      const { status } = expense;
      const approver = expense.approvers?.find(({ userID }) => userID === authUserID);
      if (
        approver?.status !== ApproverStatus.Approved &&
        approver?.status !== ApproverStatus.Rejected
      ) {
        allowedExpenseStatuses.push(ExpenseStatuses.Submitted);
      }
      if (isFM) {
        allowedExpenseStatuses.push(ExpenseStatuses.Approved, ExpenseStatuses.Rejected);
      }
      return !status || allowedExpenseStatuses.includes(status);
    }
    return true;
  }, [expense, isFM, authUserID]);

  const handleDeleteReceipt = async (fileID) => {
    try {
      setActiveReceiptId(fileID);
      setIsDeletingReceipts(true);
      await deleteReceipt(fileID);
      removeReceiptsFromCache([fileID]);
      setActiveReceiptId(null);
      handleSelectReceipt(false, fileID);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Delete receipt",
        description: "Failed to delete the receipt. Please try again.",
      });
    } finally {
      setShowReceiptViewModal(null);
      setIsDeletingReceipts(false);
    }
  };

  const handleDeleteReceipts = async () => {
    try {
      setIsDeletingReceipts(true);
      const receiptsIDsToDelete = selectedReceipts.map(({ fileID }) => fileID);
      await PromiseAllSettled(receiptsIDsToDelete.map(deleteReceipt));
      removeReceiptsFromCache(receiptsIDsToDelete);
      setSelectedReceipts([]);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Delete receipt",
        description: "Failed to delete the receipt. Please try again.",
      });
    } finally {
      setIsDeletingReceipts(false);
    }
  };

  const handleSelectReceipt = (selected, fileID) => {
    if (selected) {
      return setSelectedReceipts([...selectedReceipts, { fileID }]);
    }
    return setSelectedReceipts(selectedReceipts.filter((r) => r.fileID !== fileID));
  };

  const handleAttachToExpense = async () => {
    if (!expenseId) {
      return;
    }
    try {
      // if we are attaching from modal use that receipt id otherwise use the selected ones
      const fileIds =
        (showReceiptViewModal && [showReceiptViewModal.fileID]) ||
        selectedReceipts.map((r) => r.fileID);
      await attachReceipts(fileIds);
      removeReceiptsFromCache(fileIds);
      setSelectedReceipts([]);
      if (showReceiptViewModal) {
        setShowReceiptViewModal(null);
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: "Attach receipt",
        description: "Failed to attach receipt to expense. Please try again.",
      });
    }
  };

  const handleShowReceiptViewModal = (receipt) => {
    setShowReceiptViewModal(receipt);
  };

  const renderLoading = () => <ReceiptLoader spinning />;

  const renderNoData = () => (
    <>
      <HeadingStyled as="h5">No receipts added</HeadingStyled>
      <ReceiptNoReceiptPlaceholder onClick={openFileDialog} canEdit />
    </>
  );

  const renderReceipts = (receiptsToRender) => {
    const groupedReceipts = _groupBy(receiptsToRender, ({ uploadDate }) =>
      moment(uploadDate).startOf("day").format(),
    );
    const receiptGroups = _map(groupedReceipts, (groupItems, groupName) => (
      <ReceiptsBinPreview
        key={`receipts-bin-preview-${groupName}`}
        receipts={groupItems}
        groupName={groupName}
        onDeleteReceipt={handleDeleteReceipt}
        onSelectReceipt={handleSelectReceipt}
        onViewReceipt={handleShowReceiptViewModal}
        selectedReceipts={selectedReceipts}
        activeReceiptId={activeReceiptId}
      />
    ));

    const actionsAvailable = expenseId && !!selectedReceipts.length;
    return (
      <>
        <HeadingStyled as="h5">
          Drop image or PDF to upload or{" "}
          <ChooseFileButton id="upload-to-receipt-bin-button" onClick={openFileDialog}>
            choose file
          </ChooseFileButton>
        </HeadingStyled>
        <DividerStyled />
        <Heading as="h4">Stored receipts</Heading>
        <ReceiptsScrollable>{receiptGroups}</ReceiptsScrollable>
        {actionsAvailable && (
          <ReceiptBinActionBarStyled
            placement="drawer"
            onAttach={isAttachEnabled && handleAttachToExpense}
            onDelete={handleDeleteReceipts}
            attachingReceipt={isUpdatingExpenseReceipts}
            deletingReceipt={isDeletingReceipts}
          />
        )}
      </>
    );
  };

  const sortedReceipts = useMemo(() => sortData(receipts, ["uploadDate"], ["desc"]), [receipts]);
  const hasReceipts = sortedReceipts.length > 0;

  if (error) return null;
  if (isReceiptsLoading) return renderLoading();
  return hasReceipts ? (
    <>
      {renderReceipts(sortedReceipts)}
      {showReceiptViewModal && (
        <ReceiptViewModal
          receipt={showReceiptViewModal}
          onAttach={expenseId && isAttachEnabled && handleAttachToExpense}
          onDelete={expenseId && handleDeleteReceipt}
          onCancel={() => handleShowReceiptViewModal(null)}
          attachingReceipt={isUpdatingExpenseReceipts}
          deletingReceipt={isDeletingReceipts}
        />
      )}
    </>
  ) : (
    renderNoData()
  );
};

ReceiptsBinContent.propTypes = {
  match: PropTypes.shape({
    path: PropTypes.string,
    params: PropTypes.shape({
      id: PropTypes.string,
    }),
  }),
  delegateOf: PropTypes.string,
  openFileDialog: PropTypes.func,
};

export default withRouter(ReceiptsBinContent);
