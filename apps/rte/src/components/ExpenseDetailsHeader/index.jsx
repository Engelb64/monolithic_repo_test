import { memo, useContext, useEffect, useState } from "react";
import _isEmpty from "lodash/isEmpty";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Permissions, RoleCode } from "@core/access-checker";
import { PaymentType } from "@core/rule-builder";
import { Button, Inline, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useDwollaInfo from "../../common/useDwollaInfo";
import useAuthUserHasFeatures from "../../common/useFeatureFlag";
import { useIsExpenseLocked } from "../../common/useIsExpenseLocked";
import usePersistentCache, {
  MY_EXPENSE_ACTIVE_TAB,
  MY_EXPENSE_PAGE_FILTER,
} from "../../common/usePersistentCache";
import { userHasFeatures } from "../../common/userHasFeatures";
import { getUpdateExpenseMutation } from "../../services/graphql/mutations";
import API from "../../services/rest/api";
import { ExpenseStatuses, MyExpenseFilters } from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import { DelegateGuardModal } from "../ReimbursementsModals/DelegateGuardModal";
import { MarkPaidIndirectModal } from "../ReimbursementsModals/MarkPaidIndirectModal";
import { ReimbursementsVerificationModal } from "../ReimbursementsModals/ReimbursementsVerificationModal";
import { RetryPaymentModal } from "../ReimbursementsModals/RetryPaymentModal";
import ApproveButton from "./ApproveButton";
import ArchivedIndicator from "./ArchivedIndicator";
import DeleteOOPModal from "./DeleteOOPModal";
import ExpenseDenyModal from "./ExpenseDenyModal";
import ExpenseSendBackModal from "./ExpenseSendBackModal";
import MarkPaidIndirectButton from "./MarkPaidIndirectButton";
import PostButton from "./PostButton";
import PresubmittedExpenseMessage from "./PresubmittedExpenseMessage";
import RetryPaymentButton from "./RetryPaymentButton";
import SubmitButton from "./SubmitButton";
import UnarchiveButton from "./UnarchiveButton";
import UndoSubmitButton from "./UndoSubmitButton";

const { MOBILE } = MQBreakPoints;

const media = generateMedia({
  medium: `${MOBILE.maxWidth}px`,
});

const ActionBarStyled = styled.menu`
  min-height: 3.375rem;
  margin: 0;

  ${media.lessThan("medium")`
  padding: 0;
  `}
`;

const InlineStyled = styled(Inline)`
  ${media.greaterThan("medium")`
  align-items: center;
  margin-left: -5%;
  padding-left: 5%;

  #submit-expense-btn,
  #delete-expense-btn,
  #approve-expense-btn,
  #deny-expense-btn,
  #post-expense-btn {
    margin-left: 0.5rem;
  }
  `}

  ${media.lessThan("medium")`
  span {
    padding: 0 !important;
    margin: 0 !important;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  `}
`;

const NotReadyToSubmitSpan = styled.span`
  color: ${Colors.danger_red};
  display: inline-block;
  margin-right: 1rem;
  padding-bottom: 0.5rem;
`;

const BoldStyled = styled.span`
  font-weight: 500;
`;

const ModalMap = {
  DELETE: "delete",
  DENY: "deny",
  SEND_BACK: "sendBack",
  REIMBURSEMENT_VERIFICATION: "reimbursementVerification",
  MARK_PAID_INDIRECT: "markAsPaidIndirect",
  RETRY_PAYMENT: "retryPayment",
};

const ActionBar = ({
  expense: {
    ID,
    status,
    sentBackDateTime,
    form,
    paymentType,
    user,
    isTransactionSettled,
    currentApprover,
    fields,
    isOOP,
    isMileage,
    receiptAffidavit,
    bubbles,
    lockInfo,
  },
  orgDwollaCustomerData,
  userDwollaCustomerData,
  goBack,
  goNext,
  updating,
  refetchExpense,
}) => {
  const { isLocked } = useIsExpenseLocked({ lockInfo, ID });
  const [modal, setModal] = useState(null);
  const [shouldRefetchTransferByExpense, setShouldRefetchTransferByExpense] = useState(false);
  const isCardExpense = !(isOOP || isMileage);
  const [, setFilter] = usePersistentCache(MY_EXPENSE_PAGE_FILTER);
  const [, setActiveTab] = usePersistentCache(MY_EXPENSE_ACTIVE_TAB);
  const authUser = useContext(AuthUserContext);

  const { isSubmitOrApprovePressedRef, permissions, prioritizeRole } =
    useContext(ExpenseDetailsContext);
  const isFMRole = prioritizeRole === RoleCode.FM;
  const isSPRole = prioritizeRole === RoleCode.SP;
  const isEARole = prioritizeRole === RoleCode.EA;
  const areSplitsNotReady = form?.areSplitsReadyToSubmit?.some(
    (reason) => !_isEmpty(reason.notReadyToSubmitReasons),
  );

  const formIsNotReadyToSubmit =
    isSubmitOrApprovePressedRef.current &&
    (!!form?.notReadyToSubmitReasons || areSplitsNotReady) &&
    prioritizeRole !== RoleCode.FM;

  useEffect(
    () => {
      isSubmitOrApprovePressedRef.current = false;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ID],
  );
  const handleSubmitOrApprove = () => {
    isSubmitOrApprovePressedRef.current = true;
  };

  const isReimbursementsFeatureEnabled = userHasFeatures(authUser.toggles, [
    featureFlags.REIMBURSEMENTS,
  ]);

  const isUnarchiveFeatureEnabled = userHasFeatures(authUser.toggles, [
    featureFlags.UNARCHIVE_EXPENSE,
  ]);

  const isUserReimbursementsPolicyEnabled = useAuthUserHasFeatures([
    featureFlags.REIMBURSEMENTS_USER_POLICY,
  ]);

  const { dwollaInfoLoading, userHasNoVerifiedBankAccount } = useDwollaInfo(
    authUser?.organization?.ID,
    user.ID,
    isReimbursementsFeatureEnabled,
  );

  // this property is used to take into account expenses that may be marked
  // as "non-reimbursable" or not
  // for legacy expenses that are OOP, mark true;
  const isExpenseReimbursable = fields?.reimbursement
    ? fields?.reimbursement?.isReimbursable
    : isOOP;

  const isReimbursementVerificationNeeded =
    isReimbursementsFeatureEnabled &&
    userHasNoVerifiedBankAccount &&
    isExpenseReimbursable &&
    user.reimbursementPolicy !== "indirect";

  const isDenied = bubbles?.some((elem) => elem.title === "Denied Payment");

  const handleOnCompleted = () => {
    setModal(null);
    goNext();
  };

  const handleUndoSubmit = () => {
    setFilter(
      `${ExpenseStatuses.Unsubmitted},${ExpenseStatuses.PendingSettlement},${ExpenseStatuses.ReadyToSubmit}`,
    );
    setActiveTab(MyExpenseFilters.NotSubmitted);
    refetchExpense();
  };

  const renderSendBackButton = () => (
    <Button
      id="send-back-expense-btn"
      type="quaternary"
      size="large"
      onClick={() => setModal(ModalMap.SEND_BACK)}
      disabled={updating || isLocked}
    >
      Send back
    </Button>
  );

  const renderMarkPaidIndirectButton = () => (
    <MarkPaidIndirectButton
      onClick={() => setModal(ModalMap.MARK_PAID_INDIRECT)}
      disabled={isLocked}
    />
  );

  const [updateExpense] = useMutation(getUpdateExpenseMutation());
  const renderMarkPaidIndirectButtonWithoutModal = () => (
    <MarkPaidIndirectButton
      disabled={isLocked}
      onClick={async () => {
        try {
          await updateExpense({
            variables: {
              id: ID,
              input: {
                fields: {
                  reimbursement: {
                    status: "Paid - Indirect",
                    paymentDateTime: new Date().toISOString(),
                  },
                },
              },
            },
          }).then(() => {
            refetchExpense();
          });
        } catch (err) {
          API.logError(API.LogLevel.error, {
            message: "GraphQL error in updateExpense mutation",
            details: {
              error: err,
            },
          });
        }
      }}
    />
  );

  const renderRetryPaymentButton = () => {
    if (
      (user.archived || user.reimbursementPolicy === "indirect") &&
      isUserReimbursementsPolicyEnabled
    ) {
      return null;
    }
    return (
      <RetryPaymentButton
        disabled={isLocked}
        onClick={() => {
          setModal(ModalMap.RETRY_PAYMENT);
        }}
        expenseID={ID}
        hasOrgBankAccount={Boolean(
          orgDwollaCustomerData?.orgDwollaCustomerInfo?.fundingSources?.length > 0,
        )}
        hasSpenderBankAccount={Boolean(
          userDwollaCustomerData?.userDwollaCustomerInfo?.fundingSources?.length > 0,
        )}
        refetchTransferByExpense={[
          shouldRefetchTransferByExpense,
          setShouldRefetchTransferByExpense,
        ]}
      />
    );
  };

  const renderApproveButton = () => (
    <ApproveButton
      expenseID={ID}
      disabled={updating || isLocked}
      onCompleted={handleOnCompleted}
      onClick={handleSubmitOrApprove}
    />
  );

  const renderPostButton = () => (
    <PostButton expenseID={ID} disabled={updating || isLocked} onCompleted={goBack} />
  );

  const renderDeleteExpenseButton = () => (
    <Button
      id="delete-expense-btn"
      color={Colors.danger_red}
      type="danger-btn"
      size="large"
      onClick={() => setModal(ModalMap.DELETE)}
      disabled={updating || isLocked}
    >
      Delete expense
    </Button>
  );

  const renderSubmitButton = () => (
    <SubmitButton
      expenseID={ID}
      onClick={
        isReimbursementVerificationNeeded
          ? () => setModal(ModalMap.REIMBURSEMENT_VERIFICATION)
          : undefined
      }
      afterClick={handleSubmitOrApprove}
      loading={dwollaInfoLoading}
      disabled={updating || isLocked}
      onCompleted={handleOnCompleted}
      receiptAffidavit={receiptAffidavit.receiptAffidavitAvailable}
      refetchExpense={refetchExpense}
    />
  );

  const renderUndoSubmitButton = () => (
    <UndoSubmitButton
      expenseID={ID}
      disabled={updating || isLocked}
      onCompleted={handleUndoSubmit}
    />
  );

  const renderDenyButton = () => (
    <Button
      id="deny-expense-btn"
      type="deny"
      size="large"
      onClick={() => setModal(ModalMap.DENY)}
      disabled={updating || isLocked}
    >
      Deny expense
    </Button>
  );

  const setExpenseApprovedAvailableActions = () =>
    isReimbursementsFeatureEnabled && isExpenseReimbursable ? (
      <>
        {!["Paid - Direct", "Paid - Indirect", "Pending Payment"].includes(
          fields?.reimbursement?.status,
        ) && renderSendBackButton()}
        {["Payment Error", "Payment Cancelled"].includes(fields?.reimbursement?.status) &&
          renderMarkPaidIndirectButton()}
        {fields?.reimbursement?.status === "Unpaid" &&
          (!orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable ||
            !fields?.reimbursement?.isOrgDirectPolicy) &&
          renderMarkPaidIndirectButtonWithoutModal()}
        {["Payment Error", "Payment Cancelled"].includes(fields?.reimbursement?.status) &&
          orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable &&
          renderRetryPaymentButton()}
        {renderPostButton()}
      </>
    ) : (
      <>
        {renderSendBackButton()}
        {renderPostButton()}
      </>
    );

  const renderActionButtons = () => {
    if (prioritizeRole === RoleCode.FM && !permissions.has(Permissions.expenses.edit)) {
      return null;
    }

    switch (status) {
      case ExpenseStatuses.Rejected:
        return isFMRole ? (
          <>
            {renderSendBackButton()}
            {renderApproveButton()}
            {renderPostButton()}
          </>
        ) : null;
      case ExpenseStatuses.Unsubmitted:
      case ExpenseStatuses.ReadyToSubmit:
      case ExpenseStatuses.PendingSettlement:
        return (
          <>
            {formIsNotReadyToSubmit && (
              <NotReadyToSubmitSpan>Required fields missing</NotReadyToSubmitSpan>
            )}
            {paymentType !== PaymentType.Card && renderDeleteExpenseButton()}
            {isSPRole && renderSubmitButton()}
            {isEARole || (isFMRole && renderApproveButton())}
          </>
        );
      case ExpenseStatuses.Submitted:
        if (
          prioritizeRole !== RoleCode.FM &&
          prioritizeRole !== RoleCode.EA &&
          authUser &&
          (authUser.ID === user.ID ||
            authUser.delegateOf?.some((delegatee) => delegatee && delegatee.ID === user.ID))
        ) {
          return renderUndoSubmitButton();
        }

        if (isFMRole || (isEARole && currentApprover?.user.ID === authUser.ID)) {
          return (
            <>
              {formIsNotReadyToSubmit && (
                <NotReadyToSubmitSpan>Required fields missing</NotReadyToSubmitSpan>
              )}
              {renderSendBackButton()}
              {!isCardExpense && renderDenyButton()}
              {renderApproveButton()}
            </>
          );
        }

        return null;
      case ExpenseStatuses.Approved:
        return isFMRole ? setExpenseApprovedAvailableActions() : null;
      case ExpenseStatuses.ReadyToPost:
        return (
          <>
            {isUnarchiveFeatureEnabled && isFMRole && (
              <UnarchiveButton expenseID={ID} disabled={updating || isLocked} />
            )}
            {isReimbursementsFeatureEnabled &&
              ["Payment Error", "Payment Cancelled"].includes(fields?.reimbursement?.status) &&
              renderMarkPaidIndirectButton()}
            {isReimbursementsFeatureEnabled &&
              isFMRole &&
              fields?.reimbursement?.status === "Unpaid" &&
              !isDenied &&
              (!orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable ||
                !fields?.reimbursement?.isOrgDirectPolicy) &&
              renderMarkPaidIndirectButtonWithoutModal()}
            {isReimbursementsFeatureEnabled &&
              ["Payment Error", "Payment Cancelled"].includes(fields?.reimbursement?.status) &&
              orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable &&
              renderRetryPaymentButton()}
            <ArchivedIndicator />
          </>
        );
      default:
        return null;
    }
  };

  const renderInfo = () => {
    switch (status) {
      case ExpenseStatuses.Unsubmitted:
      case ExpenseStatuses.ReadyToSubmit: {
        return sentBackDateTime && `Sent back on: ${moment(sentBackDateTime).format("MM/DD/YYYY")}`;
      }
      case ExpenseStatuses.Submitted:
        return (
          !isTransactionSettled && (
            <>
              <BoldStyled>This expense</BoldStyled> will be sent to the approver for review once the
              transaction settles.
            </>
          )
        );
      default:
        return null;
    }
  };

  const handleCompletedDelete = () => {
    setModal(null);
    Notifier.notification({
      type: "success",
      message: "Delete reimbursable expense",
      description: "Reimbursable expense successfully deleted.",
    });
    goBack();
  };

  return (
    <ActionBarStyled>
      {!isTransactionSettled && prioritizeRole !== RoleCode.SP ? (
        <PresubmittedExpenseMessage {...{ expenseStatus: status }} />
      ) : (
        <InlineStyled
          left={renderInfo()}
          right={renderActionButtons()}
          leftStyle={{
            color: Colors.monumental,
            whiteSpace: "normal",
            paddingRight: "1rem",
          }}
        />
      )}
      {modal === ModalMap.DELETE && (
        <DeleteOOPModal
          expenseID={ID}
          onClose={() => setModal(null)}
          onComplete={handleCompletedDelete}
        />
      )}
      {modal === ModalMap.SEND_BACK && (
        <ExpenseSendBackModal
          expenseID={ID}
          spenderFullName={user?.fullName}
          onClose={() => setModal(null)}
          onCompleted={handleOnCompleted}
        />
      )}
      {modal === ModalMap.DENY && (
        <ExpenseDenyModal
          expenseID={ID}
          onClose={() => setModal(null)}
          onCompleted={handleOnCompleted}
        />
      )}
      {modal === ModalMap.REIMBURSEMENT_VERIFICATION &&
        (authUser.ID === user.ID ? (
          <ReimbursementsVerificationModal onClose={() => setModal(null)} />
        ) : (
          <DelegateGuardModal onClose={() => setModal(null)} fullName={user.fullName} />
        ))}
      {modal === ModalMap.MARK_PAID_INDIRECT && (
        <MarkPaidIndirectModal
          onClose={() => setModal(null)}
          userName={user.fullName}
          transferID={fields?.reimbursement?.transferID}
          refetchExpense={refetchExpense}
        />
      )}
      {modal === ModalMap.RETRY_PAYMENT && (
        <RetryPaymentModal
          onClose={() => {
            setShouldRefetchTransferByExpense(true); // after retry operation or modal close, always ensure we refetch to get latest transfer associated with expense
            setModal(null);
          }}
          userName={user.fullName}
          transferID={fields?.reimbursement?.transferID}
          refetchExpense={refetchExpense}
        />
      )}
    </ActionBarStyled>
  );
};

ActionBar.propTypes = {
  expense: PropTypes.object,
  orgDwollaCustomerData: PropTypes.object,
  userDwollaCustomerData: PropTypes.object,
  goBack: PropTypes.func,
  goNext: PropTypes.func,
  updating: PropTypes.bool,
  refetchExpense: PropTypes.func,
};

export default memo(withRouter(ActionBar));
