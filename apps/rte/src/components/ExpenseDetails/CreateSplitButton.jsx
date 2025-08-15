import { useContext, useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Button, Notifier, Popover } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import SplitIcon from "../../assets/imgs/split-icon-vertical.svg?react";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import {
  BASE_EXPENSE_SPLITS_FRAGMENT_V2,
  BUBBLE_FRAGMENT,
  EVALUATED_EXPENSE_FORM_FRAGMENT,
} from "../../services/graphql/fragments";
import { GET_EXPENSE_EVENTS } from "../../services/graphql/queries";
import { mapExpenseGQLTypeToJS } from "../../utils/expense";

const CREATE_SPLIT = gql`
  mutation createSplit(
    $expenseId: ID!
    $input: ExpenseInput!
    $delegateOf: ID
    $prioritizeRole: String
  ) {
    createSplit(
      expenseId: $expenseId
      input: $input
      delegateOf: $delegateOf
      prioritizeRole: $prioritizeRole
    ) {
      ID
      hasSplits
      form {
        ...EvaluatedExpenseFormFragment
      }
      splits {
        ...BaseExpenseSplitsFragmentV2
      }
      bubbles {
        ...BubbleFragment
      }
      status
    }
  }
  ${EVALUATED_EXPENSE_FORM_FRAGMENT}
  ${BUBBLE_FRAGMENT}
  ${BASE_EXPENSE_SPLITS_FRAGMENT_V2}
`;

const PendingMessage = styled.span`
  color: ${Colors.danger_red};
  display: inline-block;
  font-size: 0.75rem;
  line-height: 1.5;
  margin-top: 1rem;
`;

const ButtonStyled = sansProps(styled, { hasSplits: true })(Button)`
  ${({ hasSplits }) => (hasSplits ? "margin-top: 1rem;" : "margin-top: 0.5rem;")}
  margin-right: 1rem;
`;

const CreateSplitButton = ({ expense, readyToSplit }) => {
  const { isTransactionSettled, hasSplits, ID, customFields } = expense;

  const {
    canEdit,
    setLoadingFields = () => {},
    delegateOf,
    prioritizeRole,
    updatingRef,
  } = useContext(ExpenseDetailsContext);

  const [splitBtnPopover, setSplitBtnPopover] = useState(false);

  const [createSplit, { loading }] = useMutation(CREATE_SPLIT, {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_EXPENSE_EVENTS,
        variables: { id: ID, delegateOf },
      },
    ],
  });

  const handleCreateSplit = async (e) => {
    if (e?.target?.dataset?.testid === "split-expense-btn") {
      setTimeout(async () => {
        const payload = "splits.*";
        const currencyField = "fields.forex.originatingCurrency.name";
        setLoadingFields({ type: "add", payload: currencyField });
        setLoadingFields({ type: "add", payload });

        try {
          await createSplit({
            variables: {
              expenseId: ID,
              input: mapExpenseGQLTypeToJS(
                {
                  ...expense,
                  customFields: JSON.stringify(customFields),
                  fields: null,
                  amount: 0,
                },
                {},
              ),
              delegateOf,
              prioritizeRole,
            },
          });

          setLoadingFields({ type: "remove", payload });
          setLoadingFields({ type: "remove", payload: currencyField });
        } catch (err) {
          window.console.error("Failed creating split:", err);
          Notifier.notification({
            type: "error",
            message: "Split expense",
            description: "Failed to create split. Please try again.",
          });

          setLoadingFields({ type: "remove", payload });
          setLoadingFields({ type: "remove", payload: currencyField });
        }
      }, 100);
    }
  };

  if (!canEdit) return null;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.stopPropagation();
          }
        }}
      >
        <Popover
          content={
            <span>
              In order to split the expense, please fill out the following <br />
              fields: <b>Merchant, Transaction date and amount</b>
            </span>
          }
          placement="topLeft"
          overlayClassName="popover-hint"
          visible={splitBtnPopover}
          align={{
            offset: [0, -2],
          }}
        >
          <ButtonStyled
            id={`create-split-button-${ID}`}
            icon={hasSplits ? "plus" : null}
            onClick={(e) => handleCreateSplit(e)}
            loading={loading}
            type="tertiary"
            hasSplits={hasSplits}
            disabled={!!updatingRef.current || !isTransactionSettled || !readyToSplit}
            onPointerEnter={() => {
              if (!readyToSplit) {
                setSplitBtnPopover(true);
              }
            }}
            onPointerLeave={() => setSplitBtnPopover(false)}
            data-testid="split-expense-btn"
          >
            {hasSplits ? (
              "Add split"
            ) : (
              <>
                <SplitIcon role="img" aria-label="" /> Split expense
              </>
            )}
          </ButtonStyled>
        </Popover>
      </div>
      {!isTransactionSettled && (
        <PendingMessage>Transaction must settle before expense can be split</PendingMessage>
      )}
    </>
  );
};

CreateSplitButton.propTypes = {
  expense: PropTypes.object.isRequired,
  readyToSplit: PropTypes.bool,
};

CreateSplitButton.defaultProps = {
  readyToSplit: true,
};

export default CreateSplitButton;
