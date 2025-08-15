import Axios from "axios";
import _forEach from "lodash/forEach";
import PromiseAllSettled from "promise.allsettled";

import { ExpenseApiUrls, ReceiptApiUrls, UserApiUrls } from "../restApiUrls";
import { queryConstructor } from "../utils/restHelpers";

const { getReceiptImages, getReceiptUploadURI, swapReceiptsURI } = ReceiptApiUrls;

PromiseAllSettled.shim();

// ============== Helper methods ==============

const callAPI = async (options, axios, sendRaw = false) => {
  if (!axios) console.log("_axios_ param missing at callAPI()", options);
  console.log(`Calling API …${options.url.slice(-20)}...`);
  const isSignedURI = options.url.includes("x-amz-security-token");
  const getOptions = () => {
    if (isSignedURI) {
      return {
        ...options,
        transformRequest: [
          (data, headers) => {
            delete headers.common.Authorization;
            return data;
          },
        ],
      };
    }
    return options;
  };
  const client = isSignedURI ? Axios : axios;
  const reqOptions = getOptions();
  if (sendRaw) {
    return client(reqOptions).catch((err) => console.log("callAPI error (AppSync)", { err }));
  }
  return client(reqOptions)
    .then((res) => {
      const response = res.data ? res.data : res;
      return response;
    })
    .catch((err) => console.log("callAPI error (AppSync)", { err }));
};

const getMe = async (axios) => {
  console.log("Getting me...");
  const url = UserApiUrls.getMe;
  const options = {
    url,
    method: "get",
  };
  return callAPI(options, axios);
};

const getReceiptList = async ({ expenseID, userID, delegateOf, getMapScreenshot }, axios) => {
  if (expenseID) {
    console.log(
      `Running get receipt images on expenseID: ${expenseID}${
        delegateOf ? ` ?delegateOf=${delegateOf}` : ""
      }`,
    );
  }
  if (userID) {
    console.log(
      `Running get receipt bin images for userID: ${userID}${
        delegateOf ? ` ?delegateOf=${delegateOf}` : ""
      }`,
    );
  }
  const query = queryConstructor({
    expenseID,
    userID,
    delegateOf,
    getMapScreenshot,
  });
  const url = getReceiptImages(query);
  const options = {
    url,
    method: "get",
  };
  return callAPI(options, axios);
};

const getUploadReceiptURI = async (
  { expenseID, userID, delegateOf },
  fileID,
  contentType,
  axios,
) => {
  console.log(
    `Running get upload uri for: ${expenseID || userID}${
      delegateOf ? ` ?delegateOf=${delegateOf}` : ""
    }`,
  );
  const fileName = String(fileID).split("/").pop();
  const query = queryConstructor({
    expenseID,
    userID,
    delegateOf,
    fileID: fileName,
    contentType,
  });
  const url = getReceiptUploadURI(query);
  const options = {
    url,
    method: "get",
  };
  return callAPI(options, axios);
};

// ============== Receipt methods ==============

const getReceipts = async (params, axios) => {
  console.log("Getting receipts...");
  const receipts = await getReceiptList(params, axios);
  return receipts || [];
};

const swapReceipts = async ({ expenseID, userID }, fileID, params, contentType, axios) => {
  const uploadURIRes = await getUploadReceiptURI(params, fileID, contentType, axios);

  console.log(`Swap files: ${fileID} to ${uploadURIRes.fileID}`);
  const url = swapReceiptsURI();
  const options = {
    url,
    method: "post",
    data: {
      expenseID,
      contentType,
      inputPath: fileID,
      targetPath: uploadURIRes.fileID,
    },
  };
  return callAPI(options, axios);
};

const getExpense = (expenseID, axios) => {
  console.log(`Getting expense ${expenseID}...`);
  const url = ExpenseApiUrls.getExpense(expenseID);
  const options = {
    url,
    method: "get",
  };
  return callAPI(options, axios);
};

// ============== Main handler methods ==============

const handleReceiptSwap = async (destination, source, fileID, axios, caller) => {
  let err = null;
  let newReceipt = null;
  console.log({ destination, source, fileID, caller });
  const receiptList = await getReceipts(source, axios);
  const selectedFile = receiptList.find((r) => r.fileID === fileID);
  if (!selectedFile) {
    err = `${caller} could not select receipt from list`;
    throw err;
  }
  const { type } = selectedFile;

  const uploadRes = await swapReceipts(destination, fileID, destination, type, axios);

  newReceipt = {
    lowResThumbURI: null,
    medResThumbURI: null,
    hdResThumbURI: null,
    uploadDate: new Date().toISOString(),
    type,
    ...uploadRes,
  };

  return newReceipt;
};

const handleAttachReceiptsToExpense = async (
  expenseID,
  fileIDs,
  callerID, // userID
  delegateOf,
  axios,
) => {
  let userID = delegateOf || callerID;
  if (!userID) userID = await getMe(axios).then(({ ID }) => ID);
  const fulfilled = [];
  const errs = [];
  await Promise.allSettled(
    fileIDs.map((fileID) =>
      handleReceiptSwap(
        { expenseID, delegateOf },
        { userID, delegateOf },
        fileID,
        axios,
        "handleAttachReceiptsToExpense",
      ),
    ),
  ).then((results) => {
    _forEach(results, ({ status, value, reason }) => {
      if (status === "fulfilled") {
        fulfilled.push(value);
      } else {
        errs.push(reason);
      }
    });
  });
  if (errs.length) {
    console.log(errs);
  }
  return { fulfilled, errs };
};

const handleDetachReceiptsFromExpense = async (
  expenseID,
  fileIDs,
  spenderID,
  delegateOf,
  axios,
) => {
  let userID = delegateOf || spenderID;
  if (!userID) userID = await getExpense(expenseID, axios).then(({ userID: ID }) => ID);
  const fulfilled = [];
  const errs = [];
  await Promise.allSettled(
    fileIDs.map((fileID) =>
      handleReceiptSwap(
        { userID, delegateOf },
        { expenseID, delegateOf },
        fileID,
        axios,
        "handleDetachReceiptsFromExpense",
      ),
    ),
  ).then((results) => {
    _forEach(results, ({ status, value, reason }) => {
      if (status === "fulfilled") {
        fulfilled.push(value);
      } else {
        errs.push(reason);
      }
    });
  });
  if (errs.length) {
    console.log(errs);
  }
  return { fulfilled, errs };
};

// ============== Mutation methods ==============

export const attachReceiptsToExpense = async (params, ctx) => {
  const { expenseId: expenseID, fileIds: fileIDs, userId, delegateOf } = params.arguments;
  try {
    const { fulfilled, errs } = await handleAttachReceiptsToExpense(
      expenseID,
      fileIDs,
      userId,
      delegateOf,
      ctx.axios,
    );
    if (!fulfilled.length && errs.length) {
      throw errs;
    } else {
      return fulfilled;
    }
  } catch (err) {
    console.error("Attach receipts to expense error:", err);
    throw err;
  }
};

export const detachReceiptsFromExpense = (params, ctx) => {
  const { expenseId: expenseID, fileIds: fileIDs, spenderId, delegateOf } = params.arguments;
  return handleDetachReceiptsFromExpense(expenseID, fileIDs, spenderId, delegateOf, ctx.axios)
    .then(({ fulfilled, errs }) => {
      if (!fulfilled.length && errs.length) {
        throw errs;
      } else {
        return fulfilled;
      }
    })
    .catch((err) => {
      console.error("Detach receipts from expense error:", err);
      throw err;
    });
};

export default {
  attachReceiptsToExpense,
  detachReceiptsFromExpense,
};
