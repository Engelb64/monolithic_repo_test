import { useContext, useState } from "react";
import { isEmpty } from "lodash";
import { useApolloClient, useLazyQuery, useMutation } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import {
  ATTACH_RECEIPTS_TO_EXPENSE,
  DETACH_RECEIPTS_FROM_EXPENSE,
  UPDATE_HAS_RECEIPTS,
} from "../services/graphql/mutations";
import { GET_RECEIPTS, GET_RECEIPTS_BIN } from "../services/graphql/queries";
import API from "../services/rest/api";
import { MIME_TYPES } from "../utils/constants";
import ExpenseDetailsContext from "./ExpenseDetailsContext";
import { useExpenseUserID } from "./useExpenseUserID";

const useExpenseReceipts = ({ expenseId, delegateOf = "", getMapScreenshot }) => {
  const client = useApolloClient();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const form = useContext(ExpenseDetailsContext)?.form;

  const userId = useExpenseUserID(expenseId, delegateOf);

  const [
    getReceipts,
    { data = {}, loading: getReceiptsLoading, refetch, called: getReceiptsCalled },
  ] = useLazyQuery(GET_RECEIPTS, {
    variables: { expenseId, userId, delegateOf, getMapScreenshot },
    fetchPolicy: "network-only",
    onCompleted: () => setError(false),
    onError: () => setError(true),
  });

  const [updateHasReceipts] = useMutation(UPDATE_HAS_RECEIPTS, {
    refetchQueries: ["split", "expense"],
    awaitRefetchQueries: true,
    onCompleted: () => setError(false),
    onError: () => setError(true),
  });

  const [attachReceiptsToExpense] = useMutation(ATTACH_RECEIPTS_TO_EXPENSE);

  const [detachReceiptsToExpense] = useMutation(DETACH_RECEIPTS_FROM_EXPENSE, {
    refetchQueries: [
      {
        query: GET_RECEIPTS_BIN,
        variables: delegateOf ? { delegateOf } : {},
      },
    ],
    awaitRefetchQueries: true,
    onCompleted: () => setError(false),
    onError: () => setError(true),
  });

  const getTypesOfReceipts = (receipts, fileIds = []) => {
    const typesOfExistReceipts = receipts?.map((receipt) => receipt.type) || [];
    return [
      ...typesOfExistReceipts,
      ...fileIds.map((receipt) => MIME_TYPES[receipt.split(".").pop()]),
    ];
  };

  const addReceipt = async (file) => {
    try {
      setLoading(true);
      try {
        // upload receipt file
        await API.uploadReceipt(file, expenseId, userId, delegateOf);
      } catch (e) {
        console.error("failed to upload receipt file error:", e);
        setError(true);
        Notifier.notification({
          type: "error",
          message: "Upload Receipt",
          description: e.message,
        });
      }
      // get updated/uploaded receipts
      const {
        data: { receipts },
        error: gettingReceiptsError,
      } = await client.query({
        query: GET_RECEIPTS,
        variables: { expenseId, userId, delegateOf, getMapScreenshot },
        fetchPolicy: "network-only",
      });
      if (gettingReceiptsError) {
        setError(true);
      }
      // if user uploads the first receipt then we remove the affidavit
      if (receipts.length === 1) {
        await updateHasReceipts({
          variables: {
            id: expenseId,
            input: {
              receiptAffidavit: {
                receiptAffidavitAvailable: false,
              },
              typesOfReceipts: getTypesOfReceipts(receipts),
              hasReceipts: true,
            },
            delegateOf,
          },
        });
        if (form) form.setFieldsValue({ receipt: receipts });
      } else {
        await updateHasReceipts({
          variables: {
            id: expenseId,
            input: {
              typesOfReceipts: getTypesOfReceipts(receipts),
            },
            delegateOf,
          },
        });
        if (form) form.setFieldsValue({ receipt: receipts });
      }
    } catch (e) {
      console.error("addReceipt error:", e);
    } finally {
      setLoading(false);
    }
  };

  const attachReceipts = async (fileIds) => {
    try {
      setLoading(true);
      if (!Array.isArray(fileIds) || isEmpty(fileIds)) {
        return;
      }
      await attachReceiptsToExpense({
        variables: {
          expenseId,
          delegateOf,
          fileIds,
        },
      });

      const {
        data: { receipts },
        error: gettingReceiptsError,
      } = await client.query({
        query: GET_RECEIPTS,
        variables: { expenseId, userId, delegateOf, getMapScreenshot },
        fetchPolicy: "network-only",
      });

      if (gettingReceiptsError) {
        setError(true);
      }

      // if there are not receipts in the cache and we just added some one
      if (receipts && receipts.length === 1) {
        await updateHasReceipts({
          variables: {
            id: expenseId,
            input: {
              receiptAffidavit: {
                receiptAffidavitAvailable: false,
              },
              typesOfReceipts: getTypesOfReceipts(receipts),
              hasReceipts: true,
            },
            delegateOf,
          },
        });
        if (form) form.setFieldsValue({ receipt: receipts });
      } else {
        await updateHasReceipts({
          variables: {
            id: expenseId,
            input: {
              typesOfReceipts: getTypesOfReceipts(receipts),
            },
            delegateOf,
          },
        });
        if (form) form.setFieldsValue({ receipt: receipts });
      }
    } catch (e) {
      console.error("attachReceipts error:", e);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSuccess = async (fileId) => {
    const receiptsResult = client.readQuery({
      query: GET_RECEIPTS,
      variables: { expenseId, userId, delegateOf, getMapScreenshot },
    });

    const cachedReceipts = receiptsResult?.receipts ?? [];
    const result = cachedReceipts.filter((item) => item.fileID !== fileId);

    client.writeQuery({
      query: GET_RECEIPTS,
      variables: { expenseId, userId, delegateOf, getMapScreenshot },
      data: { receipts: result },
    });
    if (result.length === 0) {
      await updateHasReceipts({
        variables: {
          id: expenseId,
          input: {
            hasReceipts: false,
            typesOfReceipts: [],
          },
          delegateOf,
        },
      });
      if (form) form.setFieldsValue({ receipt: result });
    } else {
      await updateHasReceipts({
        variables: {
          id: expenseId,
          input: {
            typesOfReceipts: getTypesOfReceipts(result),
          },
          delegateOf,
        },
      });
      if (form) form.setFieldsValue({ receipt: result });
    }
  };

  const deleteReceipt = async (fileId) => {
    setLoading(true);
    setError(false);
    try {
      try {
        await API.deleteReceipt(expenseId, userId, fileId, delegateOf);
      } catch {
        setError(true);
      }
      await handleDeleteSuccess(fileId);
    } finally {
      setLoading(false);
    }
  };

  const detachReceipt = async (fileId) => {
    setLoading(true);
    setError(false);
    try {
      await detachReceiptsToExpense({
        variables: {
          expenseId,
          delegateOf,
          fileIds: [fileId],
        },
      });
      await handleDeleteSuccess(fileId);
    } finally {
      setLoading(false);
    }
  };

  const isReceiptsLoading = getReceiptsLoading || !data?.receipts;

  return {
    loading,
    getReceipts,
    getReceiptsCalled,
    getReceiptsLoading,
    error,
    receipts: data?.receipts ?? [],
    isReceiptsLoading,
    addReceipt,
    deleteReceipt,
    attachReceipts,
    detachReceipt,
    refetch,
  };
};

export default useExpenseReceipts;
