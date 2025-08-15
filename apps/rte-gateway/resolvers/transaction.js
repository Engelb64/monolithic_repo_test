import metadataMapper from "../metadataMapper.json";
import { getUsersBatch } from "./user";

export const getInfo = async (params, ctx) => {
  const users = await getUsersBatch(params, ctx);
  return params.map((event) => {
    const { source } = event;
    const { messageType, transactionType, userID } = source;
    const feeType = `${messageType}${transactionType}`;
    return {
      user: findUser(userID, users),
      typeLabel:
        messageType === "0722" && (transactionType === "00" || transactionType === "01")
          ? metadataMapper.transactionFeeTypes[feeType]
          : metadataMapper.transactionTypeCodes[transactionType],
      status: metadataMapper.isoMessageTypes[messageType],
    };
  });
};

const findUser = (userID, users) => users.find((u) => u.ID === userID) || null;

export default {
  getInfo,
};
