import { cloneDeep, compact, find, forEach, get, has, isEqual, uniq } from "lodash";

import { CardApiUrls, PolicyApiUrls, UserApiUrls } from "../restApiUrls";
import { injectCardProps } from "../utils/injectors";
import {
  clearHiddenFields,
  createUserFormMock,
  detailsUseFormMock,
  editUserFormMock,
  executeForm,
  guestTravelerViewFormMock,
  setDefaultValues,
} from "../utils/mocks";
import { queryConstructor } from "../utils/restHelpers";
import { generateDefaultApproverRule } from "./policy";

const concatUserName = ({ firstName, lastName }) => `${firstName} ${lastName}`;

export const getCards = (params, ctx) => {
  let noCardsCount = 0;
  let userCardsCount = 0;
  const cardsList = [];
  const userIDsList = [];
  const myCardIds = [];
  params.forEach((event) => {
    const { isMe, cards, ID } = event.source;
    cardsList.push(cards);
    // If the user doesn't have any cards, keep track of it
    if (cards.length === 0) {
      noCardsCount++;
    } else {
      // Separate own cards from others cards (SP users can only request own cards)
      if (isMe) {
        cards.forEach((card) => {
          if (card.ID) {
            myCardIds.push(card.ID);
          }
        });
      } else {
        userIDsList.push(ID);
        userCardsCount += cards.length;
      }
    }
  });
  if (noCardsCount === params.length) {
    return params.map(() => []);
  }

  const apiCalls = [];
  if (userCardsCount) {
    while (userIDsList.length > 0) {
      const batch = userIDsList.splice(-25);
      const userids = batch.join(",");
      const queryString = queryConstructor({ userids });
      apiCalls.push(CardApiUrls.getCards(queryString));
    }
  }

  if (myCardIds.length) {
    apiCalls.push(CardApiUrls.getCardsMe());
  }

  Promise.all(apiCalls.map((query) => ctx.axios.get(query)))
    .then((results) => {
      const items = results.flatMap((x) => x?.data?.items).filter((x) => !!x); // filter out null / undefined items

      const result = cardsList.map((cards) =>
        cards.map((c) => {
          const card = find(items, (item) => item.ID === c.ID);
          return injectCardProps(card);
        }),
      );

      return result;
    })
    .catch((err) => {
      console.error("getCards error:", err);
      throw err;
    });
};

export const create = async (params, ctx) => {
  const { input, flags: argFlags = {} } = params.arguments;
  const { approverPlannerEnabled } = argFlags;
  const { card, defaultApprover: defaultApproverObject } = input;
  const result = {
    ...input,
    cards: [],
  };
  const errors = [];

  // need to pass default approver to user creation with new approver planner feature
  if (approverPlannerEnabled) {
    input.defaultApproverID = defaultApproverObject?.ID;
  }

  return ctx.axios
    .post(UserApiUrls.createUser(), input)
    .then(async (user) => {
      result.ID = user.data.ID;

      if (approverPlannerEnabled) {
        result.defaultApprover = user.defaultApprover;
        result.defaultApproverSchedule = user.defaultApproverSchedule;
      }

      const addServices = [];

      if (card) {
        const isCardRequest = !!card.requestor;
        let cardProperties = {
          billingAddress1: card.address.address1,
          billingCity: card.address.city,
          billingState: card.address.state,
          billingCountry: card.address.country,
          billingZipOrPostalCode: card.address.postalCode,
          cardProgramInstanceID: card.cardProgramInstanceID,
          limit: card.limit,
          userID: user.data.ID,
          cardBehavior: card.cardBehavior ?? "standard",
          cardFormat: card.cardFormat,
          firstName: card.firstName,
          lastName: card.lastName,
        };

        const issueCard = () =>
          ctx.axios
            .post(CardApiUrls.createCard(), cardProperties)
            .then((card) => ({
              property: "cardItems",
              data: [injectCardProps(card.data)],
            }))
            .catch((err) => {
              console.log(`Failed to create card: ${err.message}`, err);
              return Promise.reject(`Failed to create card: ${err.message}`);
            });

        const requestCard = () =>
          ctx.axios
            .post(CardApiUrls.createCardApprovalRequest(), cardProperties)
            .then((card) => ({
              property: "cards",
              data: card.data,
            }))
            .catch((err) => {
              console.log(`Failed to create card: ${err.message}`, err);
              return Promise.reject(`Failed to create card: ${err.message}`);
            });

        if (isCardRequest) {
          cardProperties.address = { ...card.address };
          cardProperties.shippingMethod = "standard";
          cardProperties = {
            requestor: card.requestor,
            purpose: card.requestPurpose,
            cardInfo: cardProperties,
          };
          addServices.push(requestCard);
        } else {
          addServices.push(issueCard);
        }
      }

      if (!approverPlannerEnabled) {
        const defaultApproverName = defaultApproverObject?.ID
          ? await ctx.axios
              .get(UserApiUrls.getUser(defaultApproverObject.ID))
              .then((defaultApproverUser) => concatUserName(defaultApproverUser.data))
              .catch((err) =>
                console.log(
                  `Get user error for default approver user ID ${defaultApproverObject.ID}:`,
                  err,
                ),
              )
          : null;

        const newRule = generateDefaultApproverRule(user.data.ID, defaultApproverObject?.ID);

        const createRule = async () => {
          try {
            const rule = await ctx.axios.post(PolicyApiUrls.rules(), newRule);

            const defaultApprover = {
              ID: defaultApproverObject?.ID,
              ruleID: rule.data.ID,
              name: defaultApproverName,
            };

            return { property: "defaultApprover", data: defaultApprover };
          } catch (err) {
            console.error(`Create default approver rule error: ${err.message}`, err);
            return Promise.reject(`Failed to create default approver rule. ${err.message}`);
          }
        };

        addServices.push(createRule);
      }

      return Promise.allSettled(addServices.map((action) => action()));
    })
    .then((addServices) => {
      addServices.forEach(({ value, reason, status }) => {
        if (status === "fulfilled") {
          result[value.property] = value.data;
        } else {
          errors.push(reason);
        }
      });

      if (errors.length) {
        throw errors;
      } else {
        return result;
      }
    })
    .catch((err) => {
      console.error("Create user error:", err);
      if (has(err, ["response", "data", "errorMessage"])) {
        const errorMessageFromResponse = get(err, ["response", "data", "errorMessage"]);
        throw new Error(errorMessageFromResponse);
      } else {
        throw err;
      }
    });
};

export const update = async (params, ctx) => {
  const { id, input, flags: argFlags = {} } = params.arguments;
  const { approverPlannerEnabled, spotnanaDefaultApproverEnabled } = argFlags;
  const {
    card,
    defaultApprover,
    defaultApproverSchedule,
    emailStatus,
    addEmailStatus,
    undeliverableReason,
    flags,
    expenseHubConfiguredFields,
    ...user
  } = input;
  let ruleID = get(defaultApprover, "ruleID", null);
  const hasUserInput = !!user && !isEqual(user, {});

  const getUser = async (id) => {
    const queryString = queryConstructor(
      approverPlannerEnabled ? { includedefaultapproverschedule: true } : {},
    );
    return ctx.axios
      .get(UserApiUrls.getUser(id, queryString))
      .then(async (user) => {
        let userData = user.data;

        // If we have defaultApprover input, user service is _eventually_ consistent and may not yet have DA user that was set; we need to get the DA user object and inject the DA name if so:
        if (defaultApprover) {
          const hasDefaultApproverChanged =
            get(user, "data.defaultApprover.ID", null) !== defaultApprover.ID;
          if (hasDefaultApproverChanged && !approverPlannerEnabled) {
            const defaultApproverName = await ctx.axios
              .get(UserApiUrls.getUser(defaultApprover.ID))
              .then((defaultApproverUser) => concatUserName(defaultApproverUser.data))
              .catch((err) =>
                console.error(
                  `Get user error for default approver user ID ${defaultApprover.ID}:`,
                  err,
                ),
              );
            userData = {
              ...user.data,
              defaultApprover: {
                ...defaultApprover,
                ruleID,
                name: defaultApproverName,
              },
            };
          }
        }

        return userData;
      })
      .catch((err) => {
        console.error("Get user error:", err);
        throw err;
      });
  };

  // need to pass default approver to user update with new approver planner feature
  if (approverPlannerEnabled) {
    user.defaultApproverID = defaultApprover?.ID;
    user.defaultApproverSchedule = defaultApproverSchedule;
  }

  if (spotnanaDefaultApproverEnabled && defaultApprover?.ID) {
    user.defaultApproverID = defaultApprover?.ID;
  }

  const putUser = async () => ctx.axios.put(UserApiUrls.updateUser(id), user);

  const putCard = async () => {
    const { ID, limit } = card;
    return ctx.axios.put(CardApiUrls.updateCardLimit(ID), { limit });
  };

  const setEmailStatus = () => {
    const operations = [
      {
        op: addEmailStatus ? "add" : "replace",
        path: "/emailStatus",
        value: emailStatus,
      },
    ];

    if (emailStatus === "undeliverable") {
      operations.push({
        op: undeliverableReason ? "replace" : "add",
        path: "/undeliverableReason",
        value: "manual",
      });
    }
    return ctx.axios
      .patch(UserApiUrls.updateUser(id), operations)
      .then(() => {
        console.log("Update email status success");
      })
      .catch((err) => {
        console.log("Update email status failed", err);
      });
  };

  const setExpenseHubConfiguredFields = () => {
    const operations = [
      {
        op: "add",
        path: "/expenseHubConfiguredFields",
        value: expenseHubConfiguredFields,
      },
    ];

    return ctx.axios
      .patch(UserApiUrls.updateUser(id), operations)
      .then(() => {
        console.log("Update expense hub configured fields success");
      })
      .catch((err) => {
        console.log("Update expense hub configured fields failed", err);
      });
  };

  // no longer using default approver rule with new approver planner feature
  let setDefaultApprover;
  if (!approverPlannerEnabled) {
    setDefaultApprover = async () => {
      console.log("Update default approver rule:", defaultApprover);
      const { ID: approverID } = defaultApprover;
      const defaultApproverRule = generateDefaultApproverRule(id, approverID);
      if (ruleID && ruleID !== id) {
        // Edit rule (PUT)
        console.log("Updating default approver rule:", ruleID);
        await ctx.axios.put(PolicyApiUrls.updateRule(ruleID), defaultApproverRule);
        return console.log("Update default approver policy rule success");
      }
      // else Create rule (POST)
      console.log("Creating default approver rule");
      const res = await ctx.axios.post(PolicyApiUrls.rules(), defaultApproverRule);
      ruleID = res.data.ID;
      return console.log("Create default approver policy rule success", `Rule ID: ${ruleID}`);
    };
  }

  const apiCallQueue = [];
  if (hasUserInput) {
    console.log("Enqueing users API call");
    apiCallQueue.push(putUser);
  }
  if (card) {
    console.log("Enqueing cards API call");
    apiCallQueue.push(putCard);
  }
  // no longer using default approver rule with new approver planner feature
  if (defaultApprover && !approverPlannerEnabled) {
    console.log("Enqueing policies API call");
    apiCallQueue.push(setDefaultApprover);
  }
  if (emailStatus) {
    console.log("Enqueing email status API call");
    apiCallQueue.push(setEmailStatus);
  }
  if (expenseHubConfiguredFields) {
    console.log("Enqueueing expense hub configured fields API call");
    apiCallQueue.push(setExpenseHubConfiguredFields);
  }

  const fulfilled = [];
  const errs = [];
  await Promise.allSettled(apiCallQueue.map((apiCall) => apiCall())).then((results) => {
    forEach(results, ({ status, value, reason }) => {
      if (status === "fulfilled") {
        fulfilled.push(value);
      } else {
        if (has(reason, ["response", "data", "errorMessage"])) {
          const errorMessageFromResponse = get(reason, ["response", "data", "errorMessage"]);
          console.log("Response err:", errorMessageFromResponse);
          errs.push(new Error(errorMessageFromResponse));
        } else errs.push(reason);
      }
    });
  });

  console.log("Update user API calls settled:", { fulfilled, errs });

  if (errs.length) {
    // Had at least 1 error
    console.log("Update user errors:", errs);
    // Looks like AppSync can only handle errors
    // that are instances of Error class
    // and only passes message down to clients
    throw new Error(errs.map((err) => err?.message).join("\n"));
  } else {
    // All succeeded
    console.log(`Update user success (${apiCallQueue.length} APIs called)`);
    return await getUser(id);
  }
};

export const getUsersBatch = async (params, ctx) => {
  const users = [];
  const userIDs = compact(
    uniq(
      params.map((event) => {
        const { source } = event;
        const { userID } = source;
        return userID;
      }),
    ),
  );
  console.log("Batch userIDs:", userIDs);
  const getUserById = (id) => {
    return ctx.axios.get(UserApiUrls.getUser(id)).catch((err) => {
      console.log(err);
      return null;
    });
  };
  await Promise.all(userIDs.map((userID) => getUserById(userID)))
    .then((res) => {
      if (res) {
        res.map((u) => {
          if (u?.data) {
            users.push(u.data);
          }
        });
      }
    })
    .catch((err) => {
      console.log("getUsersBatch error:", err);
    });
  return users;
};

export const getUserForm = async (params) => {
  try {
    let mock;
    const { user } = params.variables;

    switch (user.formType) {
      case "create": {
        mock = createUserFormMock();
        break;
      }
      case "edit": {
        mock = editUserFormMock();
        break;
      }
      case "details": {
        mock = detailsUseFormMock();
        break;
      }
      case "guestDetails": {
        mock = guestTravelerViewFormMock();
        break;
      }
      default: {
        console.error("Unknown type!");
        throw new Error("Unknown type");
      }
    }

    const cloneMock = cloneDeep(mock);
    const cloneUser = cloneDeep(user);
    executeForm(cloneUser, cloneMock);

    const isEntityUpdated = setDefaultValues(cloneUser, cloneMock, false);
    clearHiddenFields(cloneUser, cloneMock);
    if (isEntityUpdated) {
      executeForm(cloneUser, cloneMock);
    }

    return { ...cloneMock, user: cloneUser };
  } catch (e) {
    console.error("Get user form:", e);
    throw e;
  }
};

export default {
  getCards,
  create,
  update,
  getUsersBatch,
  getUserForm,
};
