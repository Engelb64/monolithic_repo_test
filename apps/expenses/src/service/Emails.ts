import {
  Emails as _Emails,
  Organizations,
  Users,
  type IExpense,
  type ISendMailParams,
} from "@core/center-sdk";
import { RoleCode, type IContext } from "@core/common";

import { ExpenseTypes } from "./ExpenseTypes";
import { getBaseUrl, getUserRoleForExpense } from "./helpers";

export class Emails {
  static async sendBackExpenseMail(
    ctx: IContext,
    expense: IExpense,
    comment: string,
  ): Promise<void> {
    // get role
    const roleForExpense = getUserRoleForExpense(ctx, expense);
    if (roleForExpense === RoleCode.EA || roleForExpense === RoleCode.FM) {
      // combine  apiLink
      const baseURI = getBaseUrl(ctx.env);
      const menuSectionName = ctx.user.hasToggle?.("web.ui.virtualMultiCard") ? "spend" : "mycard";
      const appLink = `${baseURI}/${menuSectionName}/expenses/${expense.ID}`;
      // get user (for email and firstname)
      const user = await Users.getByID_private(expense.userID, ctx);
      if (!user) {
        throw new Error(`User with ID ${expense.userID} not found`);
      }
      const disableNotifications = await ctx.params!.featureFlags!.getFlagValue(
        {
          organization: { key: user.orgID },
          user: { key: user.ID, email: user.emailAddress || user.loginID },
        },
        "kill-switch-disable-notifications",
      );
      if (disableNotifications) {
        return;
      }

      // get expense type (for name)
      const expenseType = await ExpenseTypes.getByID(expense.orgID, expense.expenseTypeID, ctx);
      const organization = await Organizations.getOrganization(user.orgID, ctx);

      const role = roleForExpense === RoleCode.EA ? "approver" : "financial admin";

      let approver: string = role;
      if (ctx.user.firstName && ctx.user.lastName) {
        approver = `${ctx.user.firstName} ${ctx.user.lastName}`;
      } else if (ctx.user.fullName) {
        // Capitalize
        const fullName = ctx.user.fullName
          .split(" ")
          .filter(Boolean)
          .map((part) => part[0]?.toUpperCase() + part.slice(1))
          .join(" ");
        approver = fullName || approver;
      }
      // send request
      const sendBackMailParams: ISendMailParams = {
        emails: [user.emailAddress],
        template: "email-templates/SendBackExpense.html",
        fields: {
          name: user?.firstName,
          expensetype: expenseType?.name || "",
          amount: expense?.amount ? expense.amount / 100 : 0,
          merchant: expense?.merchant?.name,
          role,
          comment,
          appLink,
          organization: organization.name,
          approver,
        },
      };
      await _Emails.sendMail(ctx, sendBackMailParams);
    }
  }
}
