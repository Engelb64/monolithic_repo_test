import { useContext, useEffect } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Form, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DeleteIcon from "../../assets/imgs/delete-icon.svg?react";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { GET_SPLIT } from "../../services/graphql/queries";
import Link from "../Link";
import SectionDetails from "./SectionDetails";

const FormStyled = styled(Form)`
  background-color: ${Colors.splits_gray};
  padding: 0.5rem 1.375rem 1.5rem 2.5rem;
  border-bottom-left-radius: 0.5rem;
  border-bottom-right-radius: 0.5rem;
`;

const LinkStyled = styled(Link)`
  color: ${Colors.danger_red} !important;
`;

const DeleteIconStyled = styled(DeleteIcon)`
  vertical-align: -1px;
  margin-right: 0.5625rem;
`;

const SplitDetailsForm = ({ expense, splitID, onDeleteSplit, isActive }) => {
  const { canEdit, delegateOf, prioritizeRole, needRefetchExpense, setNeedRefetchExpense } =
    useContext(ExpenseDetailsContext);

  // 'When splitID is not provided use parent expense' - this causes multiply rendering, removed for now in CV3-15736
  const {
    loading,
    data: { split } = { split: {} },
    refetch,
  } = useQuery(GET_SPLIT, {
    variables: {
      expenseId: expense.ID,
      id: splitID,
      delegateOf,
      prioritizeRole,
    },
    fetchPolicy: "network-only",
    skip: !isActive || !splitID,
  });

  useEffect(() => {
    if (needRefetchExpense) {
      refetch();
      setNeedRefetchExpense(false);
    }
  }, [needRefetchExpense, refetch, setNeedRefetchExpense]);

  const spinning = loading;
  const canDelete = onDeleteSplit && splitID && canEdit && isActive && !spinning;

  return (
    <Spin size="small" spinning={spinning} blur>
      <FormStyled>
        <SectionDetails
          {...{
            expense: {
              parentID: expense.ID,
              ...expense,
              ...split,
            },
            fields: split.form?.fields,
          }}
        />
        {canDelete && (
          <LinkStyled
            id={`delete-split-button-${splitID}`}
            onClick={() => onDeleteSplit?.(splitID)}
          >
            <DeleteIconStyled role="img" aria-label="" />
            Remove split
          </LinkStyled>
        )}
      </FormStyled>
    </Spin>
  );
};

SplitDetailsForm.propTypes = {
  expense: PropTypes.object.isRequired,
  splitID: PropTypes.string,
  onDeleteSplit: PropTypes.func,
  isActive: PropTypes.bool,
};

export default SplitDetailsForm;
