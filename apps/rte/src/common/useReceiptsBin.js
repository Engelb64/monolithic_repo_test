import { useState } from "react";
import { get, isArray, isEmpty, remove } from "lodash";
import moment from "moment-timezone";
import { useApolloClient, useQuery } from "react-apollo";

import { generateRandomString } from "@core/ui-legacy/utils";

import { GET_RECEIPTS_BIN } from "../services/graphql/queries";
import API from "../services/rest/api";
import { getIsPDF } from "../utils";

const useReceiptsBin = ({ delegateOf }) => {
  const client = useApolloClient();
  const [error, setError] = useState(null);

  const variables = delegateOf ? { delegateOf } : {};
  const { data = {}, loading: getReceiptsLoading } = useQuery(GET_RECEIPTS_BIN, {
    variables,
    fetchPolicy: "cache-and-network",
    onCompleted: () => setError(false),
    onError: () => setError(true),
  });

  const addReceiptToCache = (newReceipt) => {
    const receiptsResult = client.readQuery({
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf },
    });
    const receipts = get(receiptsResult, "receipts", []);

    client.writeQuery({
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf },
      data: { receipts: [...receipts, newReceipt] },
    });
  };

  const removeReceiptsFromCache = (fileIds) => {
    if (!isArray(fileIds) || isEmpty(fileIds)) {
      return;
    }
    const receiptsResult = client.readQuery({
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf },
    });
    const receipts = get(receiptsResult, "receipts", []);
    const result = receipts.filter((receipt) => !fileIds.includes(receipt.fileID));
    client.writeQuery({
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf },
      data: { receipts: result },
    });
  };

  const replaceReceiptInCache = ({ prevFileID, newFileID, file }) => {
    const receiptsResult = client.readQuery({
      query: GET_RECEIPTS_BIN,
      variables: { delegateOf },
    });
    const receipts = get(receiptsResult, "receipts", []);
    const uploadedImages = remove(receipts, (receiptItem) => receiptItem.fileID === prevFileID);

    const [uploadedImage] = uploadedImages;
    if (uploadedImage) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const imageData = reader.result;
        uploadedImage.fileID = newFileID;
        uploadedImage.URI = imageData;
        uploadedImage.hdResThumbURI = "";
        uploadedImage.type = file.type;

        client.writeQuery({
          query: GET_RECEIPTS_BIN,
          variables: { delegateOf },
          data: { receipts: [...receipts, uploadedImage] },
        });
      };

      reader.readAsDataURL(file);
    }
  };

  const addReceipt = async (file) => {
    setError(false);
    try {
      const isPdf = getIsPDF(file.type);
      const tempFileID = isPdf ? file.name : generateRandomString("uploadImage");

      const newReceipt = {
        fileID: tempFileID,
        URI: "",
        hdResThumbURI: "",
        type: file.type,
        uploadDate: moment().toISOString(),
        __typename: "Receipt",
      };

      addReceiptToCache(newReceipt);

      try {
        const { fileID } = await API.uploadReceipt(file, null, null, delegateOf);
        replaceReceiptInCache({
          prevFileID: tempFileID,
          newFileID: fileID,
          file,
        });
      } catch (uploadingError) {
        removeReceiptsFromCache([tempFileID]);
        throw uploadingError;
      }
    } catch {
      setError(true);
    }
  };

  const deleteReceipt = async (fileId) => {
    setError(false);
    try {
      await API.deleteReceipt(null, null, fileId, delegateOf);
    } catch {
      setError(true);
    }
  };

  const isReceiptsLoading = getReceiptsLoading || !get(data, "receipts", null);

  return {
    receipts: get(data, "receipts", []),
    isReceiptsLoading,
    error,
    addReceipt,
    addReceiptToCache,
    deleteReceipt,
    removeReceiptsFromCache,
  };
};

export default useReceiptsBin;
