import { CIDError, type IContext } from "@core/common";
import { DefaultTransformer, type MongoInstance, type MongoWrapper } from "@core/mongo";

import { notificationCollection } from "./schema";
import type { IEmailNotification, IOrgEmailNotification, NotificationType } from "./types";

type UpdateNotificationInput = {
  orgID: string;
  type: NotificationType;
  updates: Partial<IEmailNotification>;
};

export class Mongo {
  private static async getWrapper(ctx: IContext): Promise<MongoWrapper<IOrgEmailNotification>> {
    if (!ctx?.params?.MongoInstance) {
      throw new CIDError("MongoInstance instance was not initialized on ctx");
    }
    const instance = ctx.params.MongoInstance as MongoInstance;
    return await instance.getWrapper<IOrgEmailNotification>(
      notificationCollection.name,
      new DefaultTransformer(ctx, "ID", ctx.user.orgID),
    );
  }

  static async getOrgNotificationByOrgID(ctx: IContext): Promise<IEmailNotification[]> {
    try {
      const wrapper = await this.getWrapper(ctx);
      const orgNotifications = await wrapper.findByID(ctx.user.orgID);
      if (!orgNotifications?.data) return [];
      return orgNotifications.data;
    } catch (e) {
      ctx.logger.error("Cannot find any org notifications", { error: e });
      return [];
    }
  }

  static async createOrgNotifications(
    ctx: IContext,
    orgNotifications: IOrgEmailNotification,
  ): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.insert(orgNotifications);
  }

  static async updateOrgNotifications(ctx: IContext, data: IEmailNotification[]): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateByID(ctx.user.orgID, { $set: { data } });
  }

  static async deleteAll(ctx: IContext): Promise<void> {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.hardDeleteAll();
  }

  static async updateNotification(
    ctx: IContext,
    { orgID, type, updates }: UpdateNotificationInput,
  ) {
    const wrapper = await this.getWrapper(ctx);
    await wrapper.updateItemInNestedArray({
      id: orgID,
      arrayName: "data",
      filter: { type },
      item: updates,
    });
  }
}
