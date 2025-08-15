import _ from "lodash";

import { CardApiUrls, UserApiUrls } from "../restApiUrls";
import { injectCardInfo, injectCardProps } from "../utils/injectors";

export const create = async (params, ctx) => {
  const { input } = params.arguments;
  const { address } = input;
  const newCard = {
    billingAddress1: address.address1,
    billingCity: address.city,
    billingState: address.state,
    billingCountry: address.country,
    billingZipOrPostalCode: address.postalCode,
    ...input,
  };

  try {
    const { data } = await ctx.axios.post(CardApiUrls.createCard(), newCard);
    return injectCardProps(data);
  } catch (err) {
    console.error("Create card error:", err);
    throw err;
  }
};

const updateCardInfo = (input) => {
  const { address } = input.cardInfo;
  return {
    ...input.cardInfo,
    billingAddress1: address.address1,
    billingCity: address.city,
    billingState: address.state,
    billingCountry: address.country,
    billingZipOrPostalCode: address.postalCode,
  };
};

export const createCardApprovalRequest = async (params, ctx) => {
  const { input } = params.arguments;
  input.cardInfo = updateCardInfo(input);

  try {
    const { data } = await ctx.axios.post(CardApiUrls.createCardApprovalRequest(), input);
    return data;
  } catch (err) {
    console.error("Card request error:", err);
    throw err;
  }
};

export const updateCardApprovalRequest = async (params, ctx) => {
  const { input, cardRequestID } = params.arguments;
  input.cardInfo = updateCardInfo(input);

  try {
    const { data } = await ctx.axios.put(
      CardApiUrls.updateCardApprovalRequest(cardRequestID),
      input,
    );
    return data;
  } catch (err) {
    console.error("Card request error:", err);
    throw err;
  }
};

export const createReplacement = async (params, ctx) => {
  const { input } = params.arguments;
  const { replacedCardID, userID, reasonCode, shippingMethod } = input;

  try {
    const { data: card } = await ctx.axios.post(CardApiUrls.issueCardReplacement(replacedCardID), {
      userID,
      reasonCode,
      shippingMethod,
    });

    try {
      const { data: user } = await ctx.axios.get(UserApiUrls.getUser(userID));
      if (reasonCode === "lost" || reasonCode === "stolen") {
        const { cardID } = card;
        if (!user.cards.find((c) => c.ID === cardID)) {
          user.cards.push({ ID: cardID });
        }
      }
      return user;
    } catch (err) {
      console.error("Get user error:", err);
      throw err;
    }
  } catch (err) {
    console.error("Issue replacement card error:", err);
    throw err;
  }
};

export const getById = async (params, ctx) => {
  const { id } = params.arguments;
  try {
    const { data } = await ctx.axios.get(CardApiUrls.getCard(id));
    const card = injectCardProps(data);
    return card;
  } catch (err) {
    console.error("Get card by id error:", err);
    throw err;
  }
};

export const getCardInfo = (params) => {
  let result = [];
  params.forEach((event) => {
    const { source } = event;
    const { ID, statusCode, isActive } = source;
    result.push(injectCardInfo({ ID, statusCode, isActive }));
  });
  return result;
};

export const updateStatus = async (params, ctx) => {
  const { id, statusCode, isAdminLocked } = params.arguments;
  try {
    await ctx.axios.put(CardApiUrls.updateCardStatus(id), {
      statusCode,
      isAdminLocked,
    });

    return injectCardProps({ ID: id, statusCode });
  } catch (err) {
    console.error("Update card status error:", err);
    const statusCode = _.get(err, "response.status", 500);
    if (statusCode == 409) {
      err.message = err.response.data.errorMessage;
      throw err;
    }
    throw err;
  }
};

export default {
  create,
  createReplacement,
  getById,
  getCardInfo,
  updateStatus,
  createCardApprovalRequest,
  updateCardApprovalRequest,
};
