import { memo, useContext, useMemo, useState } from "react";
import _differenceBy from "lodash/differenceBy";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { ConstrainablePermissionGroups, Permissions, RoleCode } from "@core/access-checker";
import { Button, Divider, FooterToolbar, Icon, Notifier, Tooltip } from "@core/ui-legacy";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import { ExpenseLockContext } from "../../common/ExpenseLockProvider";
import useAsyncJobs from "../../common/useAsyncJobs";
import { userHasFeatures } from "../../common/userHasFeatures";
import {
  getUpdateExpensesMutation,
  UPDATE_EXPENSES_STATUS,
} from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { ExpenseStatuses } from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import { useCheckRestrictions } from "../RestrictedPermissionsModal/hooks";
import PrintButton from "./PrintButton";
import { useExpenseBulkActions } from "./useExpenseBulkActions";
import { useIsBulkActionsV2Enabled } from "./useExpenseBulkActions/useIsBulkActionsEnabled";

const UPDATE_EXPENSES = getUpdateExpensesMutation(`
  isPersonal
  status
`);

const SelectedCount = styled.span`
  width: 8.125rem;
  display: inline-block;
`;

const FooterToolbarStyled = styled(FooterToolbar)`
  padding: 0 1.5rem !important;
`;
const IconCount = styled(Icon)`
  vertical-align: 0 !important;
  margin-right: 0.75rem;
`;

const DividerStyled = styled(Divider)`
  height: 2.5rem !important;
  margin: 0 1.5rem !important;
`;

let messageVerbs = {};

const TooltipWrapper = ({ areSomeExpensesLocked, children }) =>
  areSomeExpensesLocked ? (
    <Tooltip
      title="Selected expenses are currently being updated. Please wait until the update is completed and try again."
      placement="topLeft"
      overlayStyle={{ minWidth: "420px" }}
    >
      <span>{children}</span>
    </Tooltip>
  ) : (
    children
  );

TooltipWrapper.propTypes = {
  areSomeExpensesLocked: PropTypes.bool,
  children: PropTypes.node,
};

const ExpensesBulkActionsBar = (props) => {
  const {
    authUser,
    expenses,
    onCompleted,
    priorityRole,
    selectedRowKeys,
    hasSelectedExpensesOnOtherPages,
    selectedExpensesOnCurrentPage,
    renderView,
    pendingUnarchive,
    setPendingUnarchive,
    clearRowSelection,
    isBulkUnarchiveV2Enabled,
    ...others
  } = props;

  const [, upsertAsyncJob] = useAsyncJobs();
  const { toggles } = useContext(AuthUserContext);
  const { lockedExpenseMap } = useContext(ExpenseLockContext);
  const checkRestrictions = useCheckRestrictions(expenses);
  const hasEditAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.expenses.edit],
  });

  const [expensesForUpdate, setExpensesForUpdate] = useState(expenses);

  const isExpenseBulkApproveV2Enabled = userHasFeatures(toggles, [
    featureFlags.EXPENSE_BULK_APPROVE_V2,
  ]);
  const isExpenseBulkMarkAsPersonalV2Enabled = userHasFeatures(toggles, [
    featureFlags.EXPENSE_BULK_MARK_AS_PERSONAL_V2,
  ]);
  const isExpenseBulkUnarchiveV2Enabled = userHasFeatures(toggles, [
    featureFlags.EXPENSE_BULK_UNARCHIVE_V2,
  ]);

  const isExpenseBulkArchiveV2Enabled = userHasFeatures(toggles, [
    featureFlags.EXPENSE_BULK_ARCHIVE_V2,
  ]);

  const isFM = useIsUserEntitledTo({
    roles: [RoleCode.FM],
  });

  const { handleBulkExpenseAction, bulkActionLoading } = useExpenseBulkActions({
    clearRowSelection,
  });

  const isBulkActionsV2Enabled = useIsBulkActionsV2Enabled();

  const areSomeExpensesLocked = useMemo(() => {
    if (!isBulkActionsV2Enabled) return false;
    return expenses?.some(
      (exp) => exp?.lockInfo?.isLocked || lockedExpenseMap?.get(exp.ID)?.isLocked,
    );
  }, [expenses, isBulkActionsV2Enabled, lockedExpenseMap]);

  if (!expenses) return null;

  let isPersonal = false;

  const getBtn = (params, text) => {
    const { onClick, key, mutationGql, ...otherParams } = params;
    const btn = (mutation, loading) => (
      <TooltipWrapper key={key} areSomeExpensesLocked={areSomeExpensesLocked}>
        <Button
          key={key}
          {...otherParams}
          size="large"
          onClick={() => onClick(mutation)}
          loading={loading || pendingUnarchive || bulkActionLoading}
          disabled={areSomeExpensesLocked || (renderView === "hub" && !hasEditAccess)}
        >
          {text}
        </Button>
      </TooltipWrapper>
    );
    if (mutationGql) {
      return (
        <Mutation
          key={`${key}-mutation`}
          mutation={mutationGql}
          refetchQueries={["expenses", "expensesView", "spendKPI"]}
          onCompleted={handleCompleted}
          onError={handleError}
        >
          {(mutation, { loading }) => btn(mutation, loading)}
        </Mutation>
      );
    }
    return btn();
  };

  const handleCompleted = (data) => {
    const { updateExpensesStatus, updateExpenses } = data;
    let failedExpenses = [];
    let isError = false;
    let description;
    const updatedExpenses = updateExpensesStatus || updateExpenses;
    const length = updateExpensesStatus?.length || updateExpenses?.length;
    if (length === 0) {
      // Really bad - all expenses failed to update
      isError = true;
      description = `Oops there was a problem ${messageVerbs.gerund} expenses. Please try again.`;
    } else if (length === expensesForUpdate.length) {
      // All good - all expenses were updated
      const text = expensesForUpdate.length === 1 ? "expense" : "expenses";
      description = `${expensesForUpdate.length} ${text} successfully ${messageVerbs.past}.`;
    } else {
      // Problem - some expense failed to update
      isError = true;
      failedExpenses = _differenceBy(expensesForUpdate, updatedExpenses, "ID");
      description = `Oops there was a problem. Only ${length} of ${expensesForUpdate.length} successfully ${messageVerbs.past}.`;
    }

    Notifier.notification({
      type: isError ? "error" : "success",
      message: "Expenses",
      description,
    });
    if (onCompleted) onCompleted(failedExpenses);
  };

  const handleError = () =>
    Notifier.notification({
      type: "error",
      message: "Expenses",
      description: `Oops there was a problem ${messageVerbs.gerund} expenses. Please try again.`,
    });

  const handleApprove = (updateExpensesStatus, expensesForApprove) => {
    setExpensesForUpdate(expensesForApprove);
    const expenseIDs = expensesForApprove.map((expense) => expense.ID);

    messageVerbs = {
      past: "approved",
      gerund: "approving",
    };

    if (isExpenseBulkApproveV2Enabled) {
      handleBulkExpenseAction({
        expenseIds: expenseIDs,
        action: "APPROVE",
        messageVerbs,
        prioritizeRole: priorityRole,
      });
      return;
    }
    updateExpensesStatus({
      variables: {
        ids: expenseIDs,
        status: ExpenseStatuses.Approved,
        prioritizeRole: priorityRole,
      },
    }).catch((err) => console.log(err));
  };

  const handleBulkUnarchive = (data) => {
    let completed = 0;
    let notCompleted = 0;

    const { updateExpensesStatus } = data;
    updateExpensesStatus.forEach((result) => {
      result.status === "completed" ? completed++ : notCompleted++;
    });
    if (completed) {
      Notifier.notification({
        type: "success",
        message: "Expenses",
        description: `${completed} expenses unarchived`,
      });
    }
    if (notCompleted) {
      Notifier.notification({
        type: "error",
        message: "Error unarchiving expenses",
        description: `Please try again`,
      });
    }
    setPendingUnarchive(false);
  };
  const handleMarkAsPersonal = (updateExpenses, expensesForMarkAsPersonal) => {
    setExpensesForUpdate(expensesForMarkAsPersonal);
    const expenseIDs = expensesForMarkAsPersonal.map((expense) => expense.ID);

    messageVerbs = {
      past: "updated",
      gerund: "updating",
    };

    if (isExpenseBulkMarkAsPersonalV2Enabled) {
      handleBulkExpenseAction({
        expenseIds: expenseIDs,
        action: isPersonal ? "MARK_AS_PERSONAL" : "UNMARK_AS_PERSONAL",
        messageVerbs,
      });
      return;
    }

    updateExpenses({
      variables: {
        ids: expenseIDs,
        input: { isPersonal },
      },
    }).catch((err) => console.log(err));
  };

  const handlePost = (updateExpensesStatus, expensesForPost) => {
    setExpensesForUpdate(expensesForPost);
    const expenseIDs = expensesForPost.map((expense) => expense.ID);

    messageVerbs = {
      past: "archived",
      gerund: "archiving",
    };

    if (isExpenseBulkArchiveV2Enabled) {
      handleBulkExpenseAction({
        expenseIds: expenseIDs,
        action: "ARCHIVE",
        messageVerbs,
      });
      return;
    }

    updateExpensesStatus({
      variables: {
        ids: expenseIDs,
        status: ExpenseStatuses.ReadyToPost,
      },
    }).catch((err) => console.log(err));
  };

  const handleUnarchive = async (expensesForUnarchive) => {
    setExpensesForUpdate(expensesForUnarchive);
    const expenseIDs = expensesForUnarchive.map((expense) => expense.ID);

    messageVerbs = {
      past: "unarchived",
      gerund: "unarchiving",
    };

    if (isExpenseBulkUnarchiveV2Enabled) {
      handleBulkExpenseAction({
        expenseIds: expenseIDs,
        action: "UNARCHIVE",
        messageVerbs,
      });
      return;
    }

    setPendingUnarchive(true);
    await upsertAsyncJob({
      jobType: ASYNC_JOB.Unarchive,
      noToast: true,
      callback: handleBulkUnarchive,
      variables: {
        input: {
          operationType: ASYNC_JOB.Unarchive,
          operations: expenseIDs.map((ID) =>
            JSON.stringify({
              expenseID: ID,
            }),
          ),
        },
      },
    });
  };
  const renderActions = () => {
    let hasPendingSettlement = false;
    let hasUnsubmitted = false;
    let hasApproved = false;
    let hasSubmitted = false;
    let hasReadyToPost = false;
    let hasAnyOther = false;
    let hasRejected = false;
    let personalCount = 0;
    let oopCount = 0;
    let hasSplits = false;
    let hasOnlyReadyToPost = true;

    expenses.forEach(
      ({ status, isTransactionSettled, isOOP, isPersonal: isPersonalExpense, splits }) => {
        if (isTransactionSettled === false) {
          hasPendingSettlement = true;
        } else if ([ExpenseStatuses.Unsubmitted, ExpenseStatuses.ReadyToSubmit].includes(status)) {
          hasUnsubmitted = true;
        } else if (status === ExpenseStatuses.Approved) {
          hasApproved = true;
        } else if (status === ExpenseStatuses.Rejected) {
          hasRejected = true;
        } else if (status === ExpenseStatuses.Submitted) {
          hasSubmitted = true;
        } else if (status === ExpenseStatuses.ReadyToPost) {
          hasReadyToPost = true;
        } else {
          hasAnyOther = true;
        }

        if (isPersonalExpense) {
          personalCount += 1;
        }

        if (isOOP) {
          oopCount += 1;
        }

        if (splits.length) {
          hasSplits = true;
        }

        if (status !== ExpenseStatuses.ReadyToPost) {
          hasOnlyReadyToPost = false;
        }
      },
    );

    const hasOnlyUnsubmitted =
      !hasPendingSettlement &&
      hasUnsubmitted &&
      !hasApproved &&
      !hasSubmitted &&
      !hasReadyToPost &&
      !hasAnyOther;
    const hasApprovedAndRejected =
      !hasPendingSettlement &&
      !hasUnsubmitted &&
      (hasApproved || hasRejected) &&
      !hasSubmitted &&
      !hasReadyToPost &&
      !hasAnyOther;
    const hasOnlySubmitted =
      !hasPendingSettlement &&
      !hasUnsubmitted &&
      !hasApproved &&
      hasSubmitted &&
      !hasReadyToPost &&
      !hasAnyOther;
    const hasOnlyNotPersonal = personalCount === 0;
    const hasOnlyNotOOP = oopCount === 0;
    const hasUnsubmittedAndSubmitted =
      !hasPendingSettlement &&
      hasUnsubmitted &&
      hasSubmitted &&
      !hasApproved &&
      !hasReadyToPost &&
      !hasAnyOther;
    const hasBothPersonalAndNot = personalCount > 0 && personalCount < expenses.length;

    const canApprove = hasOnlyUnsubmitted || hasOnlySubmitted || hasUnsubmittedAndSubmitted;

    const canSetAsPersonal = hasOnlyNotOOP && !hasReadyToPost && !hasBothPersonalAndNot;

    const canPost = hasApprovedAndRejected;

    const approveBtn = getBtn(
      {
        id: "approve-expenses-btn",
        key: "approve-expenses-btn",
        icon: "check-circle",
        type: "primary",
        onClick: (updateExpenses) =>
          checkRestrictions({
            bypass: renderView !== "hub",
            permissionGroup: ConstrainablePermissionGroups.expenses,
            entities: expenses,
            permission: Permissions.expenses.edit,
            onProceed: (expensesForApprove) => handleApprove(updateExpenses, expensesForApprove),
          }),
        mutationGql: UPDATE_EXPENSES_STATUS,
      },
      "Approve",
    );

    const postBtn =
      isFM &&
      getBtn(
        {
          id: "post-expenses-btn",
          key: "post-expenses-btn",
          icon: "file-done",
          type: "primary",
          onClick: (updateExpenses) =>
            checkRestrictions({
              bypass: renderView !== "hub",
              permissionGroup: ConstrainablePermissionGroups.expenses,
              entities: expenses,
              permission: Permissions.expenses.edit,
              onProceed: (expensesForPost) => handlePost(updateExpenses, expensesForPost),
            }),
          mutationGql: UPDATE_EXPENSES_STATUS,
          disabled: hasOnlySubmitted,
        },
        "Archive",
      );

    const personalBtnTitle = () => {
      if (hasOnlyNotPersonal || hasBothPersonalAndNot) {
        isPersonal = true;
        return "Flag as personal";
      }
      isPersonal = false;
      return "Remove personal flag";
    };

    const unarchiveBtn =
      isFM &&
      getBtn(
        {
          id: "unarchive-expenses-btn",
          key: "unarchive-post-expenses-btn",
          onClick: () =>
            checkRestrictions({
              bypass: renderView !== "hub",
              permissionGroup: ConstrainablePermissionGroups.expenses,
              entities: expenses,
              permission: Permissions.expenses.edit,
              onProceed: (expensesForUnarchive) => handleUnarchive(expensesForUnarchive),
            }),
        },
        "Unarchive",
      );

    const personalBtn = getBtn(
      {
        id: "personal-expenses-btn",
        key: "personal-expenses-btn",
        onClick: (updateExpenses) =>
          checkRestrictions({
            bypass: renderView !== "hub",
            permissionGroup: ConstrainablePermissionGroups.expenses,
            entities: expenses,
            permission: Permissions.expenses.edit,
            onProceed: (expensesForMarkAsPersonal) =>
              handleMarkAsPersonal(updateExpenses, expensesForMarkAsPersonal),
          }),
        mutationGql: UPDATE_EXPENSES,
      },
      personalBtnTitle(),
    );

    const divider = <DividerStyled key="divider" type="vertical" />;

    const actions = [];
    if (renderView !== "insights") {
      if (canApprove) {
        actions.push(approveBtn);
      }
      if (canPost) {
        actions.push(postBtn);
      }
      if (canSetAsPersonal && !hasSplits && expenses.length) {
        if (actions.length > 0) {
          actions.push(divider);
        }
        actions.push(personalBtn);
      }
      if (hasOnlyReadyToPost && isBulkUnarchiveV2Enabled) {
        actions.push(unarchiveBtn);
      }
    }
    if (!hasSelectedExpensesOnOtherPages)
      actions.push(
        <TooltipWrapper key="react-to-print" areSomeExpensesLocked={areSomeExpensesLocked}>
          <PrintButton key="react-to-print" expenses={expenses} disabled={areSomeExpensesLocked} />
        </TooltipWrapper>,
      );

    if (actions.length > 0) {
      return actions;
    }
    return "There are no bulk actions available for selected expenses.";
  };

  const renderCount = () => (
    <SelectedCount>
      <IconCount type="minus-square" onClick={clearRowSelection} />
      {hasSelectedExpensesOnOtherPages
        ? selectedRowKeys.length
        : selectedExpensesOnCurrentPage?.length}{" "}
      selected
    </SelectedCount>
  );

  return (
    <FooterToolbarStyled {...others}>
      {renderCount()}
      {renderActions()}
    </FooterToolbarStyled>
  );
};

ExpensesBulkActionsBar.propTypes = {
  authUser: PropTypes.object,
  expenses: PropTypes.array,
  onCompleted: PropTypes.func,
  priorityRole: PropTypes.string,
  selectedRowKeys: PropTypes.array,
  hasSelectedExpensesOnOtherPages: PropTypes.bool,
  selectedExpensesOnCurrentPage: PropTypes.array,
  renderView: PropTypes.string,
  pendingUnarchive: PropTypes.bool,
  setPendingUnarchive: PropTypes.func,
  clearRowSelection: PropTypes.func,
  isBulkUnarchiveV2Enabled: PropTypes.bool,
};

export default withAuthUser(memo(ExpensesBulkActionsBar));
