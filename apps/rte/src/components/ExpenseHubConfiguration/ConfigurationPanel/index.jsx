import { useCallback } from "react";

import { MAX_SELECTED_FIELDS, useExpenseHubConfiguration } from "../ConfigurationContext";
import ExpenseFieldsList from "./ExpenseFieldsList";
import {
  ActionButton,
  ActionsContainer,
  ConfigurationDrawer,
  Description,
  ExpenseFieldsListContainer,
  Search,
  StyledDivider,
  Title,
} from "./styles";

const Header = () => (
  <>
    <Title>Configure Expense Field</Title>
    <Description>
      Select up to {MAX_SELECTED_FIELDS} custom fields to display in the expense column. Drag and
      drop to reorder the priority.
    </Description>
  </>
);

const ConfigurationPanel = () => {
  const {
    isPanelVisible,
    hidePanel,
    searchValue,
    setSearchValue,
    saveSelectedFields,
    loading,
    unsavedChangesExist,
  } = useExpenseHubConfiguration();

  const handleApply = useCallback(async () => {
    await saveSelectedFields();
    hidePanel();
  }, [hidePanel, saveSelectedFields]);

  return (
    <ConfigurationDrawer
      {...{
        title: <Header />,
        placement: "right",
        visible: isPanelVisible,
        mask: true,
        maskStyle: { opacity: 0, animation: "none" },
        maskClosable: !unsavedChangesExist,
        closable: false,
        width: "450",
        onClose: hidePanel,
      }}
    >
      <Search {...{ value: searchValue, onSearch: setSearchValue }} />
      <ExpenseFieldsListContainer>
        <ExpenseFieldsList />
      </ExpenseFieldsListContainer>
      <StyledDivider />
      <ActionsContainer>
        <ActionButton {...{ type: "quaternary", onClick: hidePanel, disabled: loading }}>
          Cancel
        </ActionButton>
        <ActionButton {...{ type: "primary", onClick: handleApply, disabled: loading }}>
          Apply
        </ActionButton>
      </ActionsContainer>
    </ConfigurationDrawer>
  );
};

export default ConfigurationPanel;
