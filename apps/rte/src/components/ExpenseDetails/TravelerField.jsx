import { useContext } from "react";
import { get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Avatar, Form } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { GET_EXPENSE_FIELD_VALUES } from "../../services/graphql/queries";
import DataSelector from "../DataSelector";
import ReadOnlyField from "./ReadOnlyField";

const { Field } = Form;

const DivStyled = styled.div`
  display: inline-block;
  position: relative;
  margin-right: 0.25em;
  width: 100% !important;

  .ant-form-item-no-colon label {
    opacity: 1 !important;
  }

  .ant-select-selection-selected-value {
    margin-left: 1.75rem;
  }

  .ant-select-search {
    padding-left: 1.5rem;
  }
`;

const ItemWrapper = sansProps(styled, { canEdit: true })("div")`
  display: block;
  position: ${({ canEdit }) => (canEdit ? "absolute" : "static")};
  top: 1.25rem;
  padding: 0.5rem;
`;

const TravelerField = ({ expense, field }) => {
  const { isEnabled, isRequired, name, property, ID } = field ?? {};
  const travelerID = get(expense, property);
  const traveler = {
    ID: travelerID,
    fullName: get(expense, "fields.travel.travelerName"),
  };

  const renderTraveler = (showLabel) => (
    <>
      {!isEmpty(traveler) && (
        <ItemWrapper canEdit={canEdit}>
          <Avatar
            name={traveler.fullName}
            label={showLabel && traveler.fullName}
            userID={travelerID}
            userColor={traveler.avatarBackgroundColor}
            styleAvatar={{
              color: Colors.white,
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
            size={24}
          />
        </ItemWrapper>
      )}
    </>
  );

  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);

  if (!canEdit || !isEnabled) {
    const getText = () => {
      let text = "";
      if (traveler?.fullName) {
        text = traveler?.fullName;
      }
      return text;
    };

    return (
      <ReadOnlyField
        {...{
          expense,
          field,
          text: getText(),
          required: isRequired,
        }}
      />
    );
  }

  return (
    <DivStyled>
      <Field
        as={DataSelector}
        options={{
          id: `${property}-${ID}`,
          initialValue: traveler?.fullName ?? "",
          rules: [
            {
              required: isRequired,
              message: "Required field",
            },
          ],
          onChange: (value) => {
            updateExpense(field, expense.ID, { [property]: value });
          },
        }}
        item={{
          label: name,
          text: traveler?.fullName ?? "",
          form,
        }}
        element={{
          size: "large",
          notFoundContent: null,
          placeholder: "Enter a traveler",
          disabled: !isEnabled,
          scrollableAreaId: `${property}-${ID}`,
          children: field.values,
          variables: {
            fieldID: field.referenceID ?? field.ID,
          },
          saveOnBlur: true,
          query: GET_EXPENSE_FIELD_VALUES,
          queryDataField: "expenseFieldValues",
          optionValue: "name",
          serverSearchKey: "contains",
          offset: field.offset || null,
          totalValuesSize: field.totalValuesSize,
          loadMoreItemsOffset: 25,
        }}
      />
      {traveler?.fullName && renderTraveler()}
    </DivStyled>
  );
};

TravelerField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default TravelerField;
