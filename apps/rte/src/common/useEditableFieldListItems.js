import { useState } from "react";
import { isEmpty } from "lodash";

const useEditableFieldListItems = () => {
  const [newListItem, setNewListItem] = useState(null);
  const [editableListItem, setEditableListItem] = useState(null);

  const setNextEditableListItem = (listItems, currentItemID) => {
    if (!currentItemID) {
      currentItemID = editableListItem;
    }
    const current = listItems.findIndex((item) => item.ID === currentItemID);
    if (current < listItems.length - 1) {
      setEditableListItem(listItems[current + 1]?.ID);
    } else {
      clearEditableListItem();
    }
  };

  const clearEditableListItem = () => setEditableListItem(null);

  const [editableFieldItems, setEditableFieldItems] = useState(null);

  const [editableItemError, setEditableItemError] = useState("");

  const getNewListItemDescription = () => newListItem?.description;
  const setNewListItemDescription = (description) =>
    setNewListItem({ ...newListItem, description });

  const getNewListItemName = () => newListItem?.name;
  const setNewListItemName = (name) =>
    setNewListItem({ ...newListItem, name, ID: isEmpty(name) ? null : name });

  const clearNewListItem = () =>
    setNewListItem({ ...newListItem, name: "", ID: null, description: undefined });
  const showNewListItem = () => setNewListItem({ ID: null, name: "", ruleIDs: [] });
  const hideNewListItem = () => setNewListItem(null);

  const clearEditableItemError = () => {
    if (!isEmpty(editableItemError)) {
      setEditableItemError("");
    }
  };

  const resetNewListItem = () => {
    clearNewListItem();
    clearEditableItemError();
  };

  const resetEditableListItem = () => {
    clearEditableListItem();
    clearEditableItemError();
  };

  return {
    newListItem,
    showNewListItem,
    getNewListItemName,
    getNewListItemDescription,
    setNewListItemName,
    hideNewListItem,
    resetNewListItem,
    clearNewListItem,
    resetEditableListItem,
    editableItemError,
    setEditableItemError,
    clearEditableItemError,
    editableListItem,
    setNewListItemDescription,
    setEditableListItem,
    setNextEditableListItem,
    clearEditableListItem,
    editableFieldItems,
    setEditableFieldItems,
  };
};

export default useEditableFieldListItems;
