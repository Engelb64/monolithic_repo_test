import { useContext, useRef, useState } from "react";
import { ApolloError } from "apollo-client";
import startCase from "lodash/startCase";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { LockExpenseContext } from "../../../common/ExpenseLockProvider";
import {
  CANCEL_EXPENSE_BULK_ACTION,
  CREATE_EXPENSE_BULK_ACTION,
} from "../../../services/graphql/mutations";
import SimpleButton from "../../SimpleButton";
import type {
  BulkActionResponse,
  CancelBulkActionResponse,
  CancelExpenseBulkActionVariables,
  CreateExpenseBulkActionVariables,
  ExpenseBulkActionStatus,
  MessageVerbs,
} from "./types";

const StyledButton = styled(SimpleButton)`
  color: ${Colors.link_blue};
  text-decoration: underline;

  &:hover {
    color: navy;
  }
`;

export const useExpenseBulkActions = ({ clearRowSelection }: { clearRowSelection: () => void }) => {
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const timeoutMapRef = useRef(new Map());
  const { setLockedExpenseMap } = useContext(LockExpenseContext);

  const [createBulkExpenseMutation] = useMutation<
    BulkActionResponse,
    CreateExpenseBulkActionVariables
  >(CREATE_EXPENSE_BULK_ACTION);

  const [cancelBulkExpenseMutation] = useMutation<
    CancelBulkActionResponse,
    CancelExpenseBulkActionVariables
  >(CANCEL_EXPENSE_BULK_ACTION);

  const clearTimeoutByNotifierId = (notifierId: string) => {
    clearTimeout(timeoutMapRef.current.get(notifierId));
    timeoutMapRef.current.delete(notifierId);
  };

  const bulkLockExpensesInCache = ({ isLocked, expenseIds }) => {
    setLockedExpenseMap((prev) => {
      const newMap = new Map(prev);
      expenseIds.forEach((expenseID) => {
        if (isLocked) newMap.set(expenseID, { isLocked, originatorId: null });
        else newMap.delete(expenseID);
      });
      return newMap;
    });
  };

  const handleUndoBulkAction = async ({
    expenseIds,
    bulkActionResponse,
    notifierId,
    messageVerbs,
  }: {
    bulkActionResponse: BulkActionResponse["createExpenseBulkAction"];
    expenseIds: string[];
    messageVerbs: MessageVerbs;
    notifierId: string;
  }) => {
    Notifier.destroy(notifierId);
    clearTimeoutByNotifierId(notifierId);
    bulkLockExpensesInCache({
      isLocked: false,
      expenseIds,
    });
    try {
      const { ID: bulkActionInfoID, executionID: bulkActionExecutionID } = bulkActionResponse;
      if (!bulkActionExecutionID) throw new Error();
      const { data } = await cancelBulkExpenseMutation({
        variables: {
          bulkActionInfoID,
          bulkActionExecutionID,
        },
      });
      if (!data?.cancelExpenseBulkAction.deleted) throw new Error();
    } catch {
      Notifier.notification({
        id: notifierId,
        type: "error",
        message: `Failed to undo ${messageVerbs.gerund} expenses`,
      });
    }
  };

  const showErrorNotification = ({
    messageVerbs,
    errorMessage,
  }: {
    errorMessage: string;
    messageVerbs: MessageVerbs;
  }) => {
    Notifier.notification({
      type: "error",
      message: `Failed ${messageVerbs.gerund} expenses`,
      description: errorMessage,
    });
  };

  const hideUndoButtonOnNotifier = ({
    message,
    notifierId,
  }: {
    message: string;
    notifierId: string;
  }) => {
    const timeoutRef = setTimeout(() => {
      Notifier.notification({
        id: notifierId,
        type: "loading",
        message,
        duration: 2,
      });
    }, 6000);
    timeoutMapRef.current.set(notifierId, timeoutRef);
  };

  const handleBulkExpenseAction = async ({
    expenseIds,
    action,
    messageVerbs,
    prioritizeRole,
  }: {
    action: ExpenseBulkActionStatus;
    expenseIds: string[];
    messageVerbs: MessageVerbs;
    prioritizeRole: string;
  }) => {
    setBulkActionLoading(true);
    try {
      const { data, errors } = await createBulkExpenseMutation({
        variables: {
          bulkAction: action,
          entities: expenseIds,
          prioritizeRole,
        },
      });
      if (errors || !data) throw new ApolloError({ graphQLErrors: errors });
      const message = `${startCase(messageVerbs.gerund)} ${expenseIds.length} expense${
        expenseIds.length > 1 ? "s" : ""
      }`;
      const bulkActionResponse = data.createExpenseBulkAction;
      const notifierId = Notifier.notification({
        type: "loading",
        message,
        duration: 8,
        onClose: () => {
          clearTimeoutByNotifierId(notifierId);
        },
        rightContent: (
          <StyledButton
            onClick={() =>
              handleUndoBulkAction({
                messageVerbs,
                expenseIds,
                bulkActionResponse,
                notifierId,
              })
            }
            type="button"
          >
            Undo
          </StyledButton>
        ),
      });
      clearRowSelection();
      bulkLockExpensesInCache({
        isLocked: true,
        expenseIds,
      });
      hideUndoButtonOnNotifier({
        message,
        notifierId,
      });
    } catch (error) {
      let errorMessage;
      if (error instanceof ApolloError) {
        try {
          errorMessage = JSON.parse(error.graphQLErrors?.[0]?.message ?? "")?.message;
        } catch {
          errorMessage = String(error);
        }
      } else errorMessage = String(error);

      bulkLockExpensesInCache({
        isLocked: false,
        expenseIds,
      });
      showErrorNotification({ messageVerbs, errorMessage });
    } finally {
      setBulkActionLoading(false);
    }
  };

  return {
    bulkActionLoading,
    handleBulkExpenseAction,
  };
};
