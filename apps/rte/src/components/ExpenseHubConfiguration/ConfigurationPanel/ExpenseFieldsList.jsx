import { Checkbox, ListDraggable } from "@core/ui-legacy";

import { useExpenseHubConfiguration } from "../ConfigurationContext";
import {
  FieldsListLoader,
  ListItem,
  StyledListItemDraggable,
  UnselectedFieldsList,
} from "./styles";

const ExpenseFieldsList = () => {
  const {
    localSelectedFields,
    unselectedFields,
    loading,
    selectField,
    deselectField,
    maxSelectedFieldsReached,
    handleSelectedFieldReorder,
    isPanelVisible,
  } = useExpenseHubConfiguration();

  if (loading) {
    return <FieldsListLoader />;
  }

  if (!isPanelVisible) {
    return null;
  }

  return (
    <>
      <ListDraggable
        {...{
          onDragEnd: handleSelectedFieldReorder,
        }}
      >
        {localSelectedFields.map((field, idx) => (
          <StyledListItemDraggable {...{ key: field.ID, index: idx }}>
            <Checkbox {...{ onChange: () => deselectField(field), checked: true }}>
              <span>{field.name}</span>
            </Checkbox>
          </StyledListItemDraggable>
        ))}
      </ListDraggable>
      <UnselectedFieldsList>
        {unselectedFields.map((field) => (
          <ListItem {...{ key: field.ID }}>
            <Checkbox
              {...{
                onChange: () => selectField(field),
                checked: false,
                disabled: maxSelectedFieldsReached,
              }}
            >
              <span>{field.name}</span>
            </Checkbox>
          </ListItem>
        ))}
      </UnselectedFieldsList>
    </>
  );
};

export default ExpenseFieldsList;
