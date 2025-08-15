import { isNil } from "lodash";

import { Users } from "@core/center-sdk";
import { RoleCode, type IContext, type IUser } from "@core/common";

import { Fields } from "./Fields";

export class SNSHandler {
  public static async handle(data: any, eventType: string, ctx: IContext): Promise<void> {
    switch (eventType) {
      case "user:create":
        return SNSHandler.handleUserCreate(data, ctx);
      case "user:update":
        return SNSHandler.handleUserUpdate(data, ctx);
      default:
        ctx.logger.warn(`Could not find a handler for event of type ${eventType}`);
        return Promise.resolve();
    }
  }

  private static handleUserCreate(data: Partial<IUser>, ctx: IContext): Promise<void> {
    return SNSHandler.preselectBusinessPurpose(data, ctx);
  }

  private static async handleUserUpdate(data: Partial<IUser>, ctx: IContext): Promise<void> {
    // @ts-expect-error TS2345
    const user = await Users.getByID_private(data.ID, ctx, data.orgID);
    if (!user) {
      throw new Error(`User with ID ${data.ID} not found`);
    }

    await SNSHandler.preselectBusinessPurpose(user, ctx);
  }

  private static async preselectBusinessPurpose(
    user: Partial<IUser>,
    ctx: IContext,
  ): Promise<void> {
    if (
      isNil(user.roles) ||
      !user.roles.includes(RoleCode.FM) ||
      !isNil(user.expenseHubConfiguredFields)
    ) {
      return;
    }

    const fields = await Fields.getByOrgID({
      // @ts-expect-error TS2345
      orgID: user.orgID,
      ctx,
      showDeleted: true,
      insertListItems: false,
      showCenterManagedFields: false,
      insertVisibilityRules: false,
    });
    const businessPurposeField = fields.find((field) => field.property === "purpose");

    if (isNil(businessPurposeField)) {
      ctx.logger.warn("Could not find business purpose field to preselect");

      return;
    }

    // @ts-expect-error TS2345
    await Users.patchUser(user.ID, ctx, [
      {
        op: "add",
        path: "/expenseHubConfiguredFields",
        value: [businessPurposeField.ID],
      },
    ]);

    ctx.logger.verbose("Preselected business purpose field for user", { userID: user.ID });
  }
}
