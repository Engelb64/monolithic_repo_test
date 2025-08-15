import assert from "assert";
import _ from "lodash";

import type { IContext } from "@core/common";

import type { IExpenseDetails, RecommendationOutput } from "../Types";
import * as Conditions from "./Conditions";
import rules from "./data/rules.json";
import type { ExpenseTypeCollection, ICustomerExpenseType } from "./ExpenseTypeCollection";
import type { IRule } from "./interfaces/IRule";
import { MerchantCategoryCollection, type IMerchantCategory } from "./MerchantCategoryCollection";

class RecommendationOutputObject implements RecommendationOutput {
  constructor(expenseTypes, reason: string) {
    this.expenseTypes = _.map(
      _.uniqBy(expenseTypes, (et: any) => {
        return et.ID;
      }),
      (et) => {
        return { ID: et.ID, name: et.name };
      },
    );
    this.reason = reason;
  }

  public readonly expenseTypes: { ID: string; name: string }[] | null;
  public readonly reason: string;
}

export class Recommendation {
  static getRecomendationFromMapping(
    ctx: IContext,
    mccToFind: string | undefined,
    allExpenseTypes: ExpenseTypeCollection,
  ) {
    //If no MCC was provided, then we can't use the dynamic mapping algorithm and need to bail out.
    if (!mccToFind) {
      return new RecommendationOutputObject(null, "Merchant category code not specified.");
    }

    //Make sure we have a merchant category defined for the code. Otherwise we can't match.
    ctx.logger.verbose(
      `Attempting to make a recommendation for merchant category code ${mccToFind} using the legacy mapping algorithm...`,
    );
    const merchantCategory = MerchantCategoryCollection.instance.get(mccToFind, ctx);
    if (!merchantCategory) {
      return new RecommendationOutputObject(
        null,
        `Merchant category not found for MCC ${mccToFind}.`,
      );
    }

    let expenseTypes = Recommendation.getUsingStaticMapping(merchantCategory, allExpenseTypes);
    if (expenseTypes && expenseTypes.length !== 0) {
      return new RecommendationOutputObject(
        expenseTypes,
        "Selected using static MCC mapping algorithm.",
      );
    }

    expenseTypes = Recommendation.getUsingDynamicMapping(merchantCategory, allExpenseTypes, ctx);
    if (expenseTypes && expenseTypes.length !== 0) {
      return new RecommendationOutputObject(
        expenseTypes,
        "Selected using dynamic MCC mapping algorithm.",
      );
    }

    return new RecommendationOutputObject(
      null,
      "No similar expenses were found, and no expense type could be mapped to the specified MCC.",
    );
  }

  static getExpensesWithCurrentExpenseTypesOnly(
    historicalExpenses: IExpenseDetails[],
    allExpenseTypes: ExpenseTypeCollection,
  ): IExpenseDetails[] {
    assert(historicalExpenses, "Missing historicalExpenses.");
    assert(allExpenseTypes, "Missing allExpenseTypes.");

    const currentExpenseTypes = _.map(allExpenseTypes, (expenseType) => expenseType.ID);
    return _.filter(historicalExpenses, (expense) =>
      _.includes(currentExpenseTypes, expense.expenseTypeID),
    );
  }

  static getExpenseTypeUsageData(expenseTypes) {
    assert(expenseTypes, "Missing expenseTypes.");
    assert(_.isArray(expenseTypes), "expenseTypes is not an array.");

    if (expenseTypes.length === 0) return expenseTypes;

    const expenseTypeUsageData: any[] = [];
    expenseTypes.forEach((expenseType) => {
      const usageData = _.find(expenseTypeUsageData, (data) => {
        return data.ID === expenseType.ID;
      });

      if (usageData) {
        usageData.count++;
        if (expenseType.dateTime > usageData.lastUsed) usageData.lastUsed = expenseType.dateTime;
      } else {
        expenseTypeUsageData.push({
          ID: expenseType.ID,
          count: 1,
          lastUsed: expenseType.dateTime,
          name: expenseType.name,
        });
      }
    });

    return expenseTypeUsageData;
  }

  static getUsingStaticMapping(
    merchantCategory: IMerchantCategory,
    allExpenseTypes: ExpenseTypeCollection,
  ): any {
    assert(merchantCategory, "Missing merchantCategory.");
    assert(allExpenseTypes, "Missing allExpenseTypes.");

    const expenseTypes = _.filter(allExpenseTypes, (expenseType: any) => {
      return _.includes(expenseType.mccs, merchantCategory.code);
    });

    return expenseTypes.length > 0 ? expenseTypes : null;
  }

  static getUsingDynamicMapping(
    merchantCategory: IMerchantCategory,
    allExpenseTypes: ExpenseTypeCollection,
    ctx,
  ): ICustomerExpenseType[] {
    assert(merchantCategory, "Missing merchantCategory.");
    assert(allExpenseTypes, "Missing allExpenseTypes.");

    function findBestRule(): IRule {
      for (const rule of rules) {
        // @ts-expect-error TS2339
        const success = Conditions.evaluate(rule.if, rule.conditions, merchantCategory);
        if (success === true) return rule;
      }

      // @ts-expect-error TS2322
      return null;
    }

    //Apply the rules to find the best expense type for the specified MCC.

    //Find the matching rule. Then use the rule to find an expense type.
    const rule = findBestRule();
    if (!rule) {
      ctx.logger.verbose("No recommendations returned because a matching rule could not be found.");
      // @ts-expect-error TS2322
      return null;
    }

    let recommendations: ICustomerExpenseType[] = [];

    const [action] = rule.actions;
    if (!action) {
      throw new Error(`No action specified in rule ${rule.description}.`);
    }
    switch (action.action) {
      case "recommendExpenseTypeContainingAllWords": {
        recommendations = allExpenseTypes.findWithAllWords(_.words(action.value));
        break;
      }
      case "recommendExpenseTypeContainingAnyWord": {
        recommendations = allExpenseTypes.findWithAnyWord(_.words(action.value));
        break;
      }
      default: {
        ctx.logger.error(
          `Invalid action '${action.action}' specified in rule ${rule.description}.`,
        );
        break;
      }
    }

    //Sort the expense types by name, to make them easier to find ay a user.
    recommendations = _.sortBy(recommendations, "name");
    ctx.logger.verbose(
      `${recommendations.length} recommendations returned using rule named ${rule.description}.`,
      { recommendations },
    );
    return recommendations;
  }
}
