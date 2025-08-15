import { useState } from "react";

const useDraggableList = (data, saveReorderedList) => {
  const [list, setList] = useState(data);

  const reorderItems = (srcIdx, dstIdx) => {
    const srcItem = list[srcIdx];
    const lower = srcIdx < dstIdx;
    const newOrderedList = [];
    const lastIdx = list.length - 1;
    const targetIdx = dstIdx > lastIdx ? lastIdx : dstIdx;

    if (srcIdx === targetIdx) return list;

    list.forEach((item, index) => {
      if (index === srcIdx) return;
      if (index === targetIdx) {
        if (lower) {
          newOrderedList.push(item, srcItem);
        } else {
          newOrderedList.push(srcItem, item);
        }
      } else {
        newOrderedList.push(item);
      }
    });

    return newOrderedList;
  };

  const reorderList = (source, destination) => {
    if (source === null || destination === null) return;
    if (source.index === destination.index) return;

    const newOrderedList = reorderItems(source.index, destination.index);
    setList(newOrderedList);

    if (saveReorderedList) {
      saveReorderedList(newOrderedList);
    }
  };

  return {
    list,
    setList,
    handleReorder: reorderList,
  };
};

export default useDraggableList;
