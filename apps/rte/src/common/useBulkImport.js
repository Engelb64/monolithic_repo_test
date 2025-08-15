import { get } from "lodash";
import PromiseAllSettled from "promise.allsettled";
import { useMutation } from "react-apollo";

const error = {
  status: "error",
  message: "Oops! There was a problem syncing this item.",
};

const success = { status: "success", message: null };

const inProgress = { status: "inProgress", message: null };

const useBulkImport = (
  CREATE_ITEM,
  UPDATE_ITEM,
  updateCache,
  refetchQueries,
  itemsMap = {},
  getKey = (x) => x.ID,
  skipUpsert = () => false,
) => {
  const [createItem] = useMutation(CREATE_ITEM, {
    update: updateCache,
    refetchQueries,
  });
  const [updateItem] = useMutation(UPDATE_ITEM);

  const importItems = (newItems, { getInputValue, onImportStatusChanged }) => {
    const upsertItem = async (item) => {
      if (get(item, "importStatus.status") === "error") {
        return null;
      }

      onImportStatusChanged(item, inProgress);

      if (skipUpsert(item)) {
        onImportStatusChanged(item, success);
        return null;
      }

      const existingItem = itemsMap[getKey(item)];
      try {
        let data;

        data = await (existingItem
          ? updateItem({
              variables: { id: existingItem.ID, input: getInputValue(item) },
            })
          : createItem({
              variables: { input: getInputValue(item) },
            }));

        onImportStatusChanged(item, success);

        return data;
      } catch (err) {
        onImportStatusChanged(item, error);
        throw err;
      }
    };

    const handleErrors = (promise) =>
      promise.then(
        (response) => response,
        (err) => ({ errors: [err] }),
      );

    return PromiseAllSettled((newItems || []).filter(Boolean).map(upsertItem).map(handleErrors));
  };

  return [importItems, createItem, updateItem];
};

export default useBulkImport;
