import { useCallback, useMemo } from "react";
import gql from "graphql-tag";
import { chain, isEmpty } from "lodash";
import { useApolloClient, useMutation } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import {
  BASE_EXPENSE_SPLITS_FRAGMENT_V2,
  EVALUATED_EXPENSE_FORM_FRAGMENT,
  TRAVEL_FIELD_FRAGMENT,
} from "../services/graphql/fragments";
import { GET_EXPENSE, GET_SPLIT } from "../services/graphql/queries";
import { debounceReduce } from "../utils";

const DEBOUNCE_WAIT_MS = 450;

export const UPDATE_EXPENSE = gql`
  mutation updateExpense(
    $id: ID!
    $splitID: ID
    $input: AWSJSON!
    $delegateOf: ID
    $prioritizeRole: String
  ) {
    updateExpenseV2(
      id: $id
      splitID: $splitID
      input: $input
      delegateOf: $delegateOf
      prioritizeRole: $prioritizeRole
    ) {
      ...BaseExpenseSplitsFragmentV2
      form {
        ...EvaluatedExpenseFormFragment
      }
      fields {
        mileage {
          distance
          distanceUnits
          route
          isRoundTrip
          distanceMode
        }
        travel {
          ...TravelFieldFragment
        }
        reimbursement {
          isReimbursable
          status
          transferID
          scheduledPaymentDateTime
          paymentDateTime
          errorMessage
        }
        forex {
          originatingCurrency {
            amountTotal
            amountRaw
            crossBorderFee
            name
            namePlural
            symbol
          }
          billingCurrency {
            amountTotal
            amountRaw
            crossBorderFee
            name
            namePlural
            symbol
          }
          exchangeRate
        }
      }
      mileage @client
      isMileage
      receiptAffidavit {
        receiptAffidavitAvailable
      }
    }
  }
  ${BASE_EXPENSE_SPLITS_FRAGMENT_V2}
  ${EVALUATED_EXPENSE_FORM_FRAGMENT}
  ${TRAVEL_FIELD_FRAGMENT}
`;

const getLastSplitRefetchQuery = ({ parentExpense, splitID, delegateOf, prioritizeRole }) => {
  const splits = parentExpense?.splits;
  if (!Array.isArray(splits)) {
    return null;
  }

  const [lastSplit] = splits.slice(-1);
  if (!lastSplit || lastSplit.ID === splitID) {
    return null;
  }

  return {
    query: GET_SPLIT,
    variables: {
      expenseId: parentExpense.ID,
      id: lastSplit.ID,
      delegateOf,
      prioritizeRole,
    },
  };
};

const getActiveSplitRefetchQuery = ({ parentExpense }) => {
  if (!Array.isArray(parentExpense?.splits) || isEmpty(parentExpense?.splits)) {
    return null;
  }

  return "split";
};

const propertyToRefetchQueryGetters = (property) => {
  switch (property) {
    case "fields.forex.originatingCurrency.amountRaw":
      // had to refetch last forex split data, due to the possibility of change amount depense of calculating exchange rate
      // remains from calculation add to the last slit
      return [getLastSplitRefetchQuery];
    case "receipt":
      return [getActiveSplitRefetchQuery];
    default:
      return [];
  }
};

const getRefetchQueries = (expenseID, splitID, field, delegateOf, prioritizeRole, apolloClient) => {
  const expenseQueryData = apolloClient.readQuery({
    query: GET_EXPENSE,
    variables: {
      id: expenseID,
      delegateOf,
      prioritizeRole,
    },
  });

  return propertyToRefetchQueryGetters(field.property)
    .map((getRefetchQuery) =>
      getRefetchQuery({
        parentExpense: expenseQueryData?.expense,
        splitID,
        field,
        delegateOf,
        prioritizeRole,
      }),
    )
    .filter(Boolean);
};

const updateNotReadyToSubmitReasons = async (
  expenseID,
  delegateOf,
  prioritizeRole,
  splitID,
  isSplitUpdate,
  cache,
  splitForm,
) => {
  try {
    // we update the parent expense form in the apollo cache.
    // the updateExpenseV2 mutation does not return the parent expense form.
    if (!isSplitUpdate) return;

    const data = await cache.readQuery({
      query: GET_EXPENSE,
      variables: {
        id: expenseID,
        delegateOf,
        prioritizeRole,
      },
    });

    const form = structuredClone(data?.expense?.form);
    form.areSplitsReadyToSubmit.forEach((splitReadyToSubmit) => {
      if (splitID === splitReadyToSubmit.ID) {
        splitReadyToSubmit.notReadyToSubmitReasons = isEmpty(splitForm.notReadyToSubmitReasons)
          ? null
          : [...splitForm.notReadyToSubmitReasons];
        splitReadyToSubmit.isExpenseReadyToSubmit =
          isEmpty(splitForm.notReadyToSubmitReasons) || null;
      }
    });

    const splitsNotReadyReason = "Splits are not ready to submit";
    const filteredReasons =
      form.notReadyToSubmitReasons?.filter((item) => item !== splitsNotReadyReason) ?? [];

    if (form.areSplitsReadyToSubmit.every((item) => !!item.isExpenseReadyToSubmit)) {
      form.notReadyToSubmitReasons = isEmpty(filteredReasons) ? null : filteredReasons;
    } else {
      form.notReadyToSubmitReasons = [splitsNotReadyReason, ...filteredReasons];
    }

    await cache.writeQuery({
      query: GET_EXPENSE,
      variables: {
        id: expenseID,
        delegateOf,
        prioritizeRole,
      },
      data: {
        ...data,
        expense: { ...data.expense, form: { ...form } },
      },
    });
  } catch (e) {
    console.warn(e);
  }
};

const useExpenseUpdate = (ID, delegateOf, prioritizeRole, setLoadingFields) => {
  const [updateExpenseMutation, { loading }] = useMutation(UPDATE_EXPENSE);
  const client = useApolloClient();

  const processExpenseUpdates = useCallback(
    async (updateInvocations, splitID) => {
      // Invocation args structure is [field, splitID, changes]

      const isSplitUpdate = splitID !== ID;
      const fieldsForUpdate = chain(updateInvocations)
        .uniqBy(([field]) => field.property)
        .map(([field]) => field)
        .value();

      const loadingFields = fieldsForUpdate.map((field) =>
        isSplitUpdate ? `splits.${splitID}.${field.property}` : field.property,
      );

      try {
        loadingFields.forEach((payload) => setLoadingFields({ type: "add", payload }));

        const mergedChanges = updateInvocations.reduce(
          (acc, [, , changes]) => ({
            ...acc,
            ...changes,
          }),
          {},
        );

        const refetchQueries = fieldsForUpdate.flatMap((field) =>
          getRefetchQueries(ID, splitID, field, delegateOf, prioritizeRole, client),
        );

        await updateExpenseMutation({
          variables: {
            id: ID,
            splitID,
            input: JSON.stringify(mergedChanges),
            delegateOf,
            prioritizeRole,
          },
          update: async (
            cache,
            {
              data: {
                updateExpenseV2: { form: splitForm },
              },
            },
          ) => {
            await updateNotReadyToSubmitReasons(
              ID,
              delegateOf,
              prioritizeRole,
              splitID,
              isSplitUpdate,
              cache,
              splitForm,
            );
          },
          refetchQueries,
          awaitRefetchQueries: true,
        });

        fieldsForUpdate.forEach((field) => {
          Notifier.notification({
            type: "success",
            message: "Update expense",
            description: `${field.name} updated successfully!`,
            showHidden: true,
          });
        });
      } catch (err) {
        console.error(err);

        fieldsForUpdate.forEach((field) => {
          Notifier.notification({
            type: "error",
            message: "Update expense",
            description: `Failed to update ${field.name}. Please try again.`,
          });
        });
      } finally {
        loadingFields.forEach((payload) => setLoadingFields({ type: "remove", payload }));
      }
    },
    [ID, client, delegateOf, prioritizeRole, setLoadingFields, updateExpenseMutation],
  );

  const updateExpense = useMemo(
    () =>
      debounceReduce(async (updateInvocations) => {
        // Invocation args structure is [field, splitID, changes]

        await Promise.all(
          chain(updateInvocations)
            .groupBy(([, splitID]) => splitID)
            .map((relatedInvocations, splitID) =>
              processExpenseUpdates(relatedInvocations, splitID),
            )
            .value(),
        );
      }, DEBOUNCE_WAIT_MS),
    [processExpenseUpdates],
  );

  return {
    updateExpense,
    loading,
  };
};

export default useExpenseUpdate;
