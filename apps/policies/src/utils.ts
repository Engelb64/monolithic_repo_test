import _ from "lodash";

import { clearCache, extract } from "@core/cache-injector";
import { Users, type IRule } from "@core/center-sdk";
import {
  AccessChecker,
  Permissions,
  RoleCode,
  UserBase as User,
  type IContext,
  type IUser,
} from "@core/common";
import { ConditionOperator } from "@core/rule-builder";

import { RuleType } from "./rules/Types";
import { AMOUNT_ACTION_OPTIONS, SpecialValues } from "./Types";

export class Utils {
  // takes a property as a camelCased string and
  // turns it into string or space delimited strings
  // case parameter: upper, lower or capitalize
  static propertyNameToStringValue(propName, letterCase, dropID) {
    let result = propName;

    if (dropID == true) {
      result = result.replace("ID", ""); // remove the "ID" part

      //if we got empty string after drop
      // it's just ID prop..so leave it be
      if (result === "") {
        return "ID";
      }
    }

    switch (letterCase) {
      case "upper":
        return result.replace(/([A-Z])/g, " $1").toUpperCase();
      case "lower":
        return result.replace(/([A-Z])/g, " $1").toLowerCase();
      case "capitalize":
        result = result.replace(/([A-Z])/g, " $1");
        return `${result[0].toUpperCase()}${result.slice(1)}`;
      default:
        return result.replace(/([A-Z])/g, " $1").toLowerCase();
    }
  }

  static stringValueToCamelCaseProperty(inString) {
    if (inString === "") {
      return "";
    }

    // we can also use _.camelCase(inString) instead :)

    return inString.replace(/(?:^\w|[A-Z]|\b\w|\s+)/g, function (match, index) {
      if (Number(match) === 0) return ""; // or if (/\s+/.test(match)) for white spaces
      return index == 0 ? match.toLowerCase() : match.toUpperCase();
    });
  }

  static operatorToString(operator) {
    if (operator === "") {
      return "";
    }

    switch (operator) {
      case "all":
        return "and";
      case "any":
        return "or";
      case "eq":
        return "is";
      case "gt":
        return "greater than";
      case "gte":
        return "greater than or equal to";
      case "lt":
        return "less than";
      case "lte":
        return "less than or equal to";

      default:
        return "__";
    }
  }

  static conditionToString(condition) {
    let result = "";

    result += this.propertyNameToStringValue(condition.property, "capitalize", true) + " ";
    result += this.operatorToString(condition.operator) + " ";
    result += condition.value;

    return result;
  }

  static actionsToString(action) {
    if (action.operator === "") {
      return "";
    }

    let actionString = " set ";

    switch (action.operator) {
      case "setApproverToSpecificUser":
        actionString += action.approver.firstName + " " + action.approver.lastName;
        actionString += " to be an approver.";
        return actionString;

      default:
        return "Undefined Action in the Rule";
    }
  }

  static buildUIrepresentation(rule) {
    let representation;
    switch (rule.type) {
      case "expenses.approval.setApprover.default":
        {
          representation = this.representationForDefaultApprovals(rule);
        }
        break;
      case "expenses.approval.setApprover.custom":
        {
          representation = this.representationForCustomApprovals(rule);
        }
        break;

      default:
        return "Undefined Rule";
    }

    return representation;
  }

  static representationForCustomApprovals(rule) {
    let representation = "When ";

    for (let i = 0; i < rule.evaluation.conditions.length; i++) {
      representation += this.conditionToString(rule.evaluation.conditions[i]);

      if (rule.evaluation.conditions.length > 1 && i != rule.evaluation.conditions.length - 1) {
        representation += " " + this.operatorToString(rule.evaluation.if) + " ";
      }
    }

    for (const item of rule.evaluation.actions) {
      representation += this.actionsToString(item);
    }

    return { description: representation };
  }

  static representationForDefaultApprovals(rule) {
    return {
      userID: rule.evaluation.conditions[0].value,
      approverID: rule.evaluation.actions[0].approver.ID,
      approverName:
        rule.evaluation.actions[0].approver.firstName +
        " " +
        rule.evaluation.actions[0].approver.lastName,
    };
  }

  static convertArrToMap = (arr) =>
    arr.reduce((map, obj) => {
      map[obj.ID] = obj;
      return map;
    }, {});

  static cartesian = (arr) =>
    arr.reduce((a, b) => _.flatMap(a, (d) => b?.map((e) => [d, e].flat())), [[]]).filter(Boolean);

  static async forEachBatch(array, callback, length = 1000) {
    const count = Math.ceil(array.length / length);
    let handledCount = 0;
    while (handledCount < count) {
      const items = array.slice(handledCount * length, (handledCount + 1) * length);
      await callback(items);
      handledCount += 1;
    }
  }

  static mergeAmountConditions(amountKeys) {
    if (amountKeys[0] === ConditionOperator.EQ && amountKeys.length > 1) {
      return [amountKeys.slice(0, 2).join(","), ...amountKeys.slice(2)];
    }
    return amountKeys;
  }

  static getAmountConditions(conditions) {
    if (_.isNull(conditions?.amount)) {
      return [SpecialValues.Blank];
    }
    const amountConditions = _.pickBy(conditions, (val, key) => key.startsWith("amount"));
    if (!_.isEmpty(amountConditions)) {
      const amountConditionProperties = Object.keys(amountConditions);
      let amountKeys = _.uniq(
        amountConditionProperties.map((property) => property.split("_")[1]),
      ).sort();
      amountKeys = this.mergeAmountConditions(amountKeys);
      const amounts = amountKeys.map((key) =>
        AMOUNT_ACTION_OPTIONS.find((option) => option.ID === key),
      );
      // @ts-expect-error TS18048
      return amounts.map((value) => value.name);
    }
    return [""];
  }

  static async getAndCacheUsers(orgID: string, userID: string, ctx: IContext): Promise<IUser> {
    const userData = await extract(
      "users",
      ["ID", "firstName", "lastName", "roles", "defaultApprover", "integrationInfo", "archived"],
      orgID,
      userID,
      ctx,
    );
    return userData ? new User(userData) : (null as any);
  }

  static clearUsersCache(orgID: string) {
    return clearCache(orgID, "users");
  }

  static isApprover(user: IUser) {
    return AccessChecker.callerHasAccess(user, {
      roles: [RoleCode.FM, RoleCode.EA],
      permissions: [Permissions.expenses.edit],
    });
  }

  static async hasTravelArrangerPermission(ctx: IContext, rule: any): Promise<boolean> {
    const guestTravelerFeatureToggle = "web.ui.travel.guestTraveler";
    if (rule.type !== RuleType.defaultApprovalRouting) {
      return false;
    }
    const userID = rule?.evaluation?.conditions[0]?.value;
    let travelUsersFromAuthorizedUserScope = [];

    if (!ctx.user.hasToggle(guestTravelerFeatureToggle)) {
      if (ctx.user.travelArrangerOf) {
        // @ts-expect-error TS2322
        travelUsersFromAuthorizedUserScope = ctx.user?.travelArrangerOf;
      }
    } else if (!_.isEmpty(ctx.user.travelArrangerOfInfo)) {
      // if the GT is enabled, then look at the travelArrangerOfInfo property
      // @ts-expect-error TS18048
      ctx.params.useCacheInjector = true;
      const usersFromTravelArrangerOfInfo = await Users.getTravelArrangerUsers(ctx, {
        userID: ctx.user.ID,
        includeArchived: false,
      });
      if (usersFromTravelArrangerOfInfo?.length) {
        // @ts-expect-error TS2322
        travelUsersFromAuthorizedUserScope = usersFromTravelArrangerOfInfo;
      }
    }

    // @ts-expect-error TS2339
    const travelUser = travelUsersFromAuthorizedUserScope.find((user) => userID === user.ID);
    return !!travelUser;
  }

  static async hasTravelManagerPermission(ctx: IContext, rule: IRule): Promise<boolean> {
    if (rule.type !== RuleType.defaultApprovalRouting) {
      return false;
    }
    const userID: string = rule?.evaluation?.conditions[0]?.value as string;
    if (!_.isString(userID) || _.isEmpty(userID)) {
      return false;
    }

    const userFromRule = await Users.getByID_private(userID, ctx);
    if (!userFromRule) {
      return false;
    }

    return userFromRule.roles?.includes(RoleCode.guestTraveler);
  }

  static formatString(str: string): string {
    // @ts-expect-error TS2322
    return new URLSearchParams(`name=${str}`).get("name");
  }

  static getExtension(str: string): string {
    // @ts-expect-error TS2322
    return str.split(".").pop();
  }
}
