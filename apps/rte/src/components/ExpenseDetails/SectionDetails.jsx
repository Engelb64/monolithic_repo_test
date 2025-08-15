import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import AddToTripButton from "./AddToTripButton";

const Field = sansProps(styled, { style: true })("li")`
  ${({ style }) => style ?? ""}
  display: flex;
  align-items: center;
  width: 100%;
`;

const FieldListStyled = styled.ul`
  width: 100% !important;
  margin: 0 !important;

  .ant-form-item-label {
    font-weight: 700;
  }

  & > li {
    display: inline-block;

    & .ant-select-lg {
      width: 100%;
    }
  }

  & .ant-select,
  & .ant-input,
  & .ant-input-number {
    max-width: 27.1875rem !important;
  }
`;

const SectionDetails = ({ expense, fields }) => {
  const { isLocked, fieldTypeMap, loadingFieldsRef, orgDwollaCustomerData, shouldUseIsTripPortal } =
    useContext(ExpenseDetailsContext);
  // We should render DefaultExpenseDetailsSectionHeader for Expense Details section

  return (
    <FieldListStyled>
      {fields?.map((field = {}) => {
        const { isEnabled, isVisible, property, style, uiType, name } = field;
        const key = uiType === "section" ? name : property;

        const ElementType = fieldTypeMap[uiType];

        if (!isVisible || !ElementType) return null;
        if (
          !orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable &&
          property === "fields.reimbursement.isReimbursable"
        )
          return null;

        if (name === "Travel Details" && shouldUseIsTripPortal)
          return (
            <div style={{ marginBottom: "1.5rem" }}>
              <AddToTripButton expense={expense} />
            </div>
          );
        return (
          <Field key={key} style={style}>
            <ElementType
              expense={expense}
              field={{ ...field, isEnabled: isEnabled && !isLocked }}
              isFieldUpdating={loadingFieldsRef.current.includes(
                expense.parentID ? `splits.${expense.ID}.${property}` : property,
              )}
            />
          </Field>
        );
      })}
    </FieldListStyled>
  );
};

SectionDetails.propTypes = {
  expense: PropTypes.object.isRequired,
  fields: PropTypes.array,
};

export default SectionDetails;
