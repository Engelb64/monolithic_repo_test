import { Utils, type IDependencies, type ILambdaContext, type IUser } from "@core/common";
import { MicroService } from "@core/service";

import { Service } from "./service";

export default class EventBridgeService extends MicroService {
  constructor(packageJSON: unknown, params?: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: unknown, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.logger.verbose("Got an event", { event });
    ctx.params = this.params;
    ctx.user = {
      ID: "CARDS_SERVICE",
      loginID: "cards-service@centerid.com",
      roles: ["CR"],
    } as IUser;

    const timestamp = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    try {
      const cards = await Service.getProvisioningCards(ctx, timestamp);
      if (cards.length) {
        ctx.logger.warn(
          `WARNING: Detected ${cards.length} stuck inProvision cards, created before ${timestamp}`,
          {
            total: cards.length,
            cards,
          },
        );
      }
    } catch (err) {
      ctx.logger.error("Error getting stuck inProvision cards", { error: err, timestamp });
    }

    return;
  }
}
