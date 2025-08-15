import { useEffect, useState } from "react";

import useDraggableList from "./useDraggableList";

const addCheckedProperty = (item, selectedItems, primaryProperty) => {
  const isSelectedItem = selectedItems.some(
    (selectedItem) =>
      (selectedItem[primaryProperty] || selectedItem.ID) === (item[primaryProperty] || item.ID),
  );
  return {
    ...item,
    checked: isSelectedItem,
  };
};

const useSelectableAndDraggableList = (
  data,
  selectedItems = [],
  saveReorderedList,
  primaryProperty = "referenceID",
) => {
  const [list, setList] = useState([]);
  const {
    list: orderedList,
    setList: setOrderedList,
    handleReorder,
  } = useDraggableList([], saveReorderedList);

  useEffect(() => {
    const newList = data
      .map((item) => addCheckedProperty(item, selectedItems, primaryProperty))
      .sort((a, b) => a.name.localeCompare(b.name));
    setList(newList);
  }, [selectedItems, data, primaryProperty]);

  useEffect(() => setOrderedList(selectedItems), [selectedItems, setOrderedList]);

  const changeSelectedItem = (item, value) => {
    const updatedItem = { ...item, checked: value };
    const index = list.findIndex(
      (listItem) =>
        (listItem[primaryProperty] || listItem.ID) === (item[primaryProperty] || item.ID),
    );

    setList([...list.slice(0, index), updatedItem, ...list.slice(index + 1)]);
    const updatedOrderedItemIndex = orderedList.findIndex(
      (orderedListItem) =>
        (orderedListItem[primaryProperty] || orderedListItem.ID) ===
        (item[primaryProperty] || item.ID),
    );

    if (value) {
      setOrderedList([...orderedList, updatedItem]);
    } else {
      setOrderedList([
        ...orderedList.slice(0, updatedOrderedItemIndex),
        ...orderedList.slice(updatedOrderedItemIndex + 1),
      ]);
    }
  };

  return {
    list,
    orderedList,
    handleReorder,
    handleSelected: changeSelectedItem,
  };
};

export default useSelectableAndDraggableList;
