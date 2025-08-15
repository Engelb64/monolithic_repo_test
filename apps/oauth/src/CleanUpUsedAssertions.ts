import { ApiResponse, CIDError, type IContext, type ILambdaContext } from "@core/common";
import { MicroService } from "@core/service";

import { Mongo } from "./mongo";

export class CleanUpUsedAssertions extends MicroService {
  constructor(packageJSON: any, params: any) {
    super(packageJSON, params);
  }

  invoke(event: any, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.logger.verbose("Event trigger for cleanUpUsedAssertions:", { event });

    return CleanUpUsedAssertions.processEvent(ctx);
  }

  static async processEvent(ctx: IContext): Promise<any> {
    try {
      await Mongo.removeAllUnneededUsedAssertions(ctx);
    } catch (err) {
      ctx.logger.error("An error occurred while processing cleanUpUsedAssertions event", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
    return ApiResponse.noContent();
  }
}
