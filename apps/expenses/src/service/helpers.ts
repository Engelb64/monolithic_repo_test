import _ from "lodash";

import type { IExpense } from "@core/center-sdk";
import { RoleCode, type IContext } from "@core/common";

export const getBaseUrl = (env) => {
  const prefix = env === "prod" ? "my" : env;
  return `https://${prefix}.app-center.com`;
};

export const getUserRoleForExpense = (ctx: IContext, expense: IExpense) => {
  if (expense.userID === ctx.user.ID) {
    return RoleCode.SP;
  } else if (_(ctx.user?.delegateOf)?.find((d) => d.ID == expense.userID)) {
    return RoleCode.expenseDelegate;
  } else if (expense?.approvers?.some((approver) => approver.userID === ctx.user.ID)) {
    return RoleCode.EA;
  } else if (ctx.callerHasAdminAccess()) {
    return RoleCode.FM;
  }
};

export const isReversedOffset = (offset?: string): boolean => {
  if (offset) {
    const segments = offset.toLocaleLowerCase().split("|");

    return segments.includes("reversed");
  }

  return false;
};

const hasLevel2DataAttached = (expense: IExpense): boolean =>
  !!expense?.fields?.travel?.booking?.transaction?.hasLevel2;

const hasTMCDataAttached = (expense: IExpense): boolean =>
  !!expense?.fields?.travel?.booking?.tmc?.hasTMC;

export const hasEnoughTravelData = (expense: IExpense): boolean => {
  return hasLevel2DataAttached(expense) || hasTMCDataAttached(expense);
};
