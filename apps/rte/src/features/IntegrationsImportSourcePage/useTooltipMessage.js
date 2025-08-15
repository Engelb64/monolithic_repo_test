import { useCallback, useState } from "react";

export const useTooltipMessage = (entityName) => {
  const [message, setNextMsgTooltip] = useState(null);

  const handleSelectedItemsChange = useCallback(
    (selectedItems, hasKeysNotSync = true) => {
      if (!hasKeysNotSync) {
        setNextMsgTooltip(`All ${entityName} have already been imported.`);
      } else if (selectedItems.length === 0) {
        setNextMsgTooltip(`Please select the ${entityName} to import.`);
      } else {
        setNextMsgTooltip(null);
      }
    },
    [entityName],
  );

  return [message, handleSelectedItemsChange];
};
