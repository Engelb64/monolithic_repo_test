import _ from "lodash";

import { inject, overrideService, type IInjection } from "@core/cache-injector";
import type { IContext } from "@core/common";
import { fromMongoUUID } from "@core/mongo";

import { ExpenseTypes } from "./ExpenseTypes";
import type { ISpendByPivotTypeFacet, ISpendByPivotTypeItem } from "./Types";

enum PivotTypesStrings {
  costcenter = "costCenterID",
  employee = "userID",
  expensetype = "expenseTypeID",
  merchant = "merchant.ID",
}

export type SpendData = {
  ID: string;
  amount: number;
  avatarBackgroundColor: string;
  avatarURI: string;
  expenseCount: number;
  label: string;
  transactionCount: number;
  key?: string;
};

export type SpendSummary = {
  ID: string;
  average: number;
  expenseCount: number;
  projected: number;
  spend: number;
  transactionCount: number;
};

export type ISpendDataResponse = {
  items: SpendData[];
};

const getFullName = ({ firstName, lastName }: any) => `${firstName} ${lastName}`;
const getAvatar = ({ avatarBackgroundColor }) => avatarBackgroundColor;

export class PivotTypes {
  static getFieldNameFrom(pivotType: string): string {
    return PivotTypesStrings[pivotType];
  }

  static async injectNames(
    ctx: IContext,
    {
      orgID,
      pivotType,
      spendData,
    }: {
      orgID: string;
      pivotType: string;
      spendData: SpendData[];
    },
  ) {
    if (!["costcenter", "expensetype", "employee"].includes(pivotType)) {
      return;
    }

    const getExpenseTypes = () =>
      ExpenseTypes.get(
        orgID,
        {
          showDeleted: true,
          showHidden: true,
          includeGLCodes: false,
          sortByName: false,
        },
        ctx,
      );

    // avoid lambda invoking itself, expense types are part of expenses
    overrideService(orgID, "expenseTypes", getExpenseTypes);
    // @ts-expect-error TS2322
    let injection: IInjection = null;
    const injections: IInjection[] = [];

    if (pivotType === "costcenter") {
      injection = {
        path: "",
        IDName: "ID",
        service: "costCenters",
        injectName: "label",
        injectValue: "name",
      };
    } else if (pivotType === "employee") {
      injections.push(
        {
          path: "",
          IDName: "ID",
          service: "users",
          injectName: "label",
          injectValue: getFullName,
          reqProps: ["firstName", "lastName"],
        },
        {
          path: "",
          IDName: "ID",
          service: "users",
          injectName: "avatarBackgroundColor",
          injectValue: getAvatar,
          reqProps: ["avatarBackgroundColor"],
        },
      );
    } else if (pivotType === "expensetype") {
      injection = {
        path: "",
        IDName: "ID",
        service: "expenseTypes",
        injectName: "label",
        injectValue: "name",
      };
    } else {
      return;
    }

    try {
      await inject(spendData, pivotType === "employee" ? injections : [injection], orgID, ctx);
    } catch (err) {
      ctx.logger.error("An error occured while injecting values.", { error: err });
    }

    spendData.forEach((obj) => {
      if (!obj.label) {
        obj.label = "Unknown";
      }
    });
  }

  static getCorrectItemID(itemID: string, isBufferID: boolean) {
    return itemID ? (isBufferID ? fromMongoUUID(itemID) : itemID) : "null";
  }

  static groupInsights = (values) => {
    const result = [];
    values.reduce((res, value) => {
      if (!res[value.ID]) {
        res[value.ID] = { ...value, amount: 0, expenseCount: 0, transactionCount: 0 };
        // @ts-expect-error TS2345
        result.push(res[value.ID]);
      }
      res[value.ID].amount += value.amount;
      res[value.ID].expenseCount += value.expenseCount;
      res[value.ID].transactionCount += value.transactionCount;
      return res;
    }, {});
    return result;
  };

  static convertResultsFromMongo(result: ISpendByPivotTypeFacet[], pivotType: string) {
    const mainExpensesArray = result[0]?.notSplits || result[0]?.splits;
    let additionalExpenseArray: ISpendByPivotTypeItem[] = result[0]?.notSplits
      ? result[0].splits
      : [];
    const isBufferID = !!(pivotType === "costcenter" || pivotType === "expensetype");

    const convertResult = mainExpensesArray
      ?.filter((el) => !!el?.amount)
      .map((item) => {
        const itemID = PivotTypes.getCorrectItemID(item?.ID, isBufferID);
        const additionalExpense = additionalExpenseArray
          ?.filter((el) => !!el?.amount)
          .find((aItem) => {
            const additionalItemID = PivotTypes.getCorrectItemID(aItem?.ID, isBufferID);
            return itemID === additionalItemID;
          });
        let expenseCount = item?.expenseCount;

        if (additionalExpense) {
          expenseCount = item?.expenseCount + additionalExpense?.expenseCount;
          additionalExpenseArray = additionalExpenseArray.filter((filterItem) => {
            const additionalItemID = PivotTypes.getCorrectItemID(additionalExpense?.ID, isBufferID);
            const filteredItemID = PivotTypes.getCorrectItemID(filterItem?.ID, isBufferID);
            return additionalItemID !== filteredItemID;
          });
        }

        return {
          ID: _.isArray(itemID) && itemID.length === 1 ? itemID[0] : itemID,
          label:
            pivotType === "merchant"
              ? item?.label || "Unknown"
              : _.isArray(itemID) && itemID.length === 1
                ? itemID[0]
                : itemID,
          amount: additionalExpense ? item?.amount + additionalExpense?.amount : item?.amount,
          expenseCount,
          transactionCount: expenseCount,
          avatarURI: item?.avatarURI,
        };
      });

    if (additionalExpenseArray?.length) {
      additionalExpenseArray
        .filter((el) => !!el?.amount)
        .forEach((item) => {
          const itemID = PivotTypes.getCorrectItemID(item?.ID, isBufferID);
          convertResult?.push({
            ID: _.isArray(itemID) && itemID.length === 1 ? itemID[0] : itemID,
            label:
              pivotType === "merchant"
                ? item?.label || "Unknown"
                : _.isArray(itemID) && itemID.length === 1
                  ? itemID[0]
                  : itemID,
            amount: item?.amount,
            expenseCount: item?.expenseCount,
            transactionCount: item?.expenseCount,
            avatarURI: item?.avatarURI,
          });
        });
    }

    if (pivotType.includes("customFields")) {
      let expensesAmount = 0;
      let expensesCount = 0;
      result[0]?.AllCount?.forEach((item) => {
        expensesAmount += item?.amount || 0;
        expensesCount += item?.expenseCount || 0;
      });
      let resultAmount = 0;
      let resultCount = 0;
      convertResult?.forEach((item) => {
        resultAmount += item?.amount || 0;
        resultCount += item?.expenseCount || 0;
      });
      if (expensesAmount > resultAmount) {
        const diffAmount = expensesAmount - resultAmount;
        const diffCount = expensesCount - resultCount;
        convertResult?.push({
          ID: "Unassigned",
          label: "Unassigned",
          amount: diffAmount,
          expenseCount: diffCount,
          transactionCount: diffCount,
          avatarURI: null,
        });
      }
    }
    return PivotTypes.groupInsights(convertResult);
  }
}
