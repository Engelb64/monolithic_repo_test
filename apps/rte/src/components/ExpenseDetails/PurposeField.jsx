import { useContext, useEffect, useMemo, useRef, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import usePurposes from "../../common/usePurposes";
import { GET_PURPOSES } from "../../services/graphql/queries";
import DataSelector from "../DataSelector";
import ReadOnlyField from "./ReadOnlyField";

const PurposeField = ({ expense, field }) => {
  const { isRequired = false, property, name } = field ?? {};
  const [loading, setLoading] = useState(false);
  const isFocusOnPopup = useRef(false);

  const { canEdit, form, updateExpense } = useContext(ExpenseDetailsContext);
  // we dont show error in split
  const { isASplit } = expense;

  const { removePurpose } = usePurposes(field);

  const initialValue = useMemo(() => {
    const initValue = _get(expense, property);
    return initValue;
  }, [expense, property]);

  useEffect(
    () => {
      if (initialValue !== form.getFieldValue(property)) {
        form.setFieldsValue({ [property]: initialValue });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialValue, property],
  );

  if (!canEdit) {
    return <ReadOnlyField expense={expense} field={field} />;
  }

  const onRemovePurpose = async (opt) => {
    setLoading(true);
    await removePurpose(field.referenceID ? field.referenceID : field.ID, opt.ID, expense.user.ID);
    setLoading(false);
  };

  const mapPurposes = (purposes) => {
    let recent = [];
    let suggested = [];
    if (purposes && purposes.recentFields) {
      recent = purposes.recentFields.map((p) => ({
        ID: p.ID,
        name: p.name,
        group: {
          name: "Recent",
        },
        withRemoveButton: expense.purpose !== p.name,
        onRemove: onRemovePurpose,
      }));
      suggested = purposes.suggestedFields.map((p) => ({
        ID: p.ID,
        name: p.name,
        group: {
          name: "All",
        },
        withRemoveButton: expense.purpose !== p.name,
        onRemove: onRemovePurpose,
      }));
    }
    return recent.concat(suggested);
  };

  const onUpdate = async (purposeName) => {
    if (expense.purpose !== purposeName) {
      setLoading(true);
      await updateExpense(field, expense.ID, {
        [property]: purposeName || null,
      });
      setLoading(false);
    }
  };

  return (
    <Form.Field
      as={DataSelector}
      options={{
        id: property,
        initialValue,
        rules: [
          {
            required: isRequired,
            message: "Required field",
          },
        ],
      }}
      item={{
        label: name,
        text: expense.purpose,
        showError: !isASplit,
        form,
      }}
      element={{
        size: "large",
        allowClear: !isRequired,
        mode: "addNew",
        notFoundContent: null,
        queryDataField: "expensePurposes",
        query: GET_PURPOSES,
        variables: {
          userID: expense.userID,
          returnObjects: true,
        },
        loading,
        groupKey: "group.name",
        isGrouped: true,
        getOptions: mapPurposes,
        placeholder: "Add a business purpose",
        fetchPolicy: "cache-first",
        onSelect: onUpdate,
        onAddNew: onUpdate,
        refetchAfterSelect: true,
        refetchAfterRemove: true,
        resetOptionsOnUpdate: true,
        withRemoveButton: true,
        defaultActiveFirstOption: true,
        caseSensitiveClientSearch: false,
        optionKey: "name",
        saveOnBlur: true,
        saveOnTabClick: true,
        highlightedFirstSearchedOption: true,
        addNewOnBlur: true,
        onInputKeyDown: (e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && form.getFieldValue(property)) {
            form.setFieldsValue({
              [property]: null,
            });
          }
        },
        onMouseLeavePopup: () => {
          isFocusOnPopup.current = false;
        },
        onMouseEnterPopup: () => {
          isFocusOnPopup.current = true;
        },
        isFocusOnPopup,
        initialValue,
        trimSearchValue: true,
      }}
    />
  );
};

PurposeField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default PurposeField;
