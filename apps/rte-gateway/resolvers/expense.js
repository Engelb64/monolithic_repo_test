import _compact from "lodash/compact";
import _get from "lodash/get";
import _uniq from "lodash/uniq";

import { CostCenterApiUrls, ExpenseApiUrls } from "../restApiUrls";
import { queryConstructor, resolverErrorResponse } from "../utils/restHelpers";
import { getUsersBatch } from "./user";

const MAX_BATCH_SIZE = 50;

export const getExpensesByIDs = async (params, ctx) => {
  const { ids, delegateOf } = params.arguments;
  if (ids.length > MAX_BATCH_SIZE) {
    throw new Error(`Too many items requested. Limit request to ${MAX_BATCH_SIZE} ids or fewer.`);
  }

  const queryString = queryConstructor({ delegateOf });
  const getExpense = (id) => {
    return ctx.axios
      .get(ExpenseApiUrls.getExpense(id, queryString))
      .then((expense) => {
        return expense.data;
      })
      .catch((err) => {
        console.error("Get getExpense error:", err);
        return null;
      });
  };

  return Promise.all(ids.map(getExpense))
    .then((res) => {
      const result = _compact(res);
      return result;
    })
    .catch((err) => {
      console.error("Get expenses error:", err);
      throw err;
    });
};

export const getUser = async (params, ctx) => {
  const users = await getUsersBatch(params, ctx);
  const findUser = (userID, users) => users.find((u) => u.ID === userID) || null;
  return params.map((event) => {
    const { source } = event;
    const { userID } = source;
    return findUser(userID, users);
  });
};

// Batch
export const getExpenseType = (params, ctx) => {
  const expenseTypeIds = _compact(
    _uniq(
      params.map((event) => {
        const { source } = event;
        const { expenseTypeID } = source;
        return expenseTypeID;
      }),
    ),
  );

  const getExpenseTypeById = (id) => {
    return ctx.axios.get(ExpenseApiUrls.getExpenseType(id)).catch((err) => {
      console.error("getExpenseTypeById error", err);
      return null;
    });
  };
  const result = [];
  return Promise.all(expenseTypeIds.map((id) => getExpenseTypeById(id)))
    .then((res) => {
      if (res) {
        params.map((event) => {
          const { source } = event;
          const { expenseTypeID } = source;
          const findExpenseType = (id) => {
            const exp = res.find((exp) => exp !== null && exp.data && exp.data.ID === id);
            return exp ? exp.data : null;
          };
          result.push(findExpenseType(expenseTypeID));
        });
      }
      return result;
    })
    .catch((err) => {
      console.error("getExpenseType error:", err);
      throw err;
    });
};

// Batch
export const getCostCenter = (params, ctx) => {
  const result = [];
  const findCostCenter = (costCenterID, ccs) => ccs.find((c) => c.ID === costCenterID) || null;
  const costCenterIDs = _compact(
    _uniq(
      params.map((event) => {
        const { source } = event;
        const { costCenterID } = source;
        return costCenterID;
      }),
    ),
  );

  const queryString = queryConstructor({ costCenterid: costCenterIDs });
  return ctx.axios
    .get(CostCenterApiUrls.getCostCenters(queryString))
    .then((res) => {
      params.forEach((event) => {
        const { source } = event;
        const { costCenterID } = source;
        result.push(findCostCenter(costCenterID, res.data));
      });
      return result;
    })
    .catch((err) => {
      console.error("getCostCenter error:", err);
      throw err;
    });
};

export const updateExpensesStatus = (params, ctx) => {
  const { ids, status, delegateOf, prioritizeRole } = params.arguments;
  const queryString = queryConstructor({
    delegateOf,
    prioritizerole: prioritizeRole,
  });
  const update = (id) =>
    ctx.axios
      .put(ExpenseApiUrls.updateExpenseStatus(id, queryString), { status })
      .then((res) => ({
        ID: id,
        status: _get(res, "status", status),
        approvers: _get(res, "approvers", null),
      }))
      .catch((err) => {
        console.error("Update expense status error", err);
        return null;
      });

  return Promise.all(ids.map((id) => update(id)))
    .then((res) => {
      const result = _compact(res);
      return result;
    })
    .catch((err) => {
      console.error("Update expenses status error:", err);
      throw err;
    });
};

export const updateExpenses = (params, ctx) => {
  const { ids, input, delegateOf } = params.arguments;
  const queryString = queryConstructor({ delegateOf });
  const update = (id) =>
    ctx.axios
      .put(ExpenseApiUrls.updateExpense(id, queryString), input)
      .then((res) => {
        console.log("Update expense success", res.data);
        return res.data;
      })
      .catch((err) => {
        console.log("Update expense error", err);
        return null;
      });

  return Promise.all(ids.map((id) => update(id)))
    .then((res) => {
      return _compact(res);
    })
    .catch((err) => {
      console.error("Update expenses error:", err);
      throw err;
    });
};

export const createExpenseBulkAction = async (params, ctx) => {
  const { bulkAction, entities, delegateOf, prioritizeRole } = params.arguments;

  const queryString = queryConstructor({
    delegateOf,
    prioritizerole: prioritizeRole,
  });

  try {
    const { data } = await ctx.axios.post(ExpenseApiUrls.createExpenseBulkAction(queryString), {
      bulkAction,
      entities,
    });
    return data;
  } catch (err) {
    console.error("Create Expense Bulk Action error:", err);
    return resolverErrorResponse(err);
  }
};

export const expenseBulkActionInfo = async (params, ctx) => {
  const { bulkActionInfoID } = params.arguments;
  try {
    const { data } = await ctx.axios.get(ExpenseApiUrls.expenseBulkActionInfo(bulkActionInfoID));
    if (data.entities) {
      data.entities = Object.entries(data.entities).map(([ID, state]) => ({
        ID,
        state,
      }));
    }
    return data;
  } catch (err) {
    console.error("expenseBulkActionInfo Error:", err);
    return resolverErrorResponse(err);
  }
};

export const cancelExpenseBulkAction = async (params, ctx) => {
  const { bulkActionInfoID, bulkActionExecutionID } = params.arguments;

  try {
    const { data } = await ctx.axios.delete(
      ExpenseApiUrls.cancelExpenseBulkAction(bulkActionInfoID, bulkActionExecutionID),
    );
    return data;
  } catch (error) {
    console.error("cancelExpenseBulkAction Error:", error);
    return resolverErrorResponse(error);
  }
};

export default {
  getExpensesByIDs,
  getUser,
  getExpenseType,
  getCostCenter,
  updateExpensesStatus,
  updateExpenses,
  createExpenseBulkAction,
  expenseBulkActionInfo,
  cancelExpenseBulkAction,
};
