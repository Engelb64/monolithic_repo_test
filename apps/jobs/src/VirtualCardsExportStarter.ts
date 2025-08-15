import { ApiResponse, RoleCode, Utils, type ILambdaContext } from "@core/common";
import { MicroService } from "@core/service";

import ExportVirtualCards from "./jobTypes/exportVirtualCards";

export type StartExportVirtualCardsEvent = {
  action: "exportVirtualCards";
  data?: {
    audience?: string[];
  };
};

export default class VirtualCardsExportStarter extends MicroService {
  async invoke(event: any, context: ILambdaContext): Promise<void> {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
      roles: [RoleCode.CR],
      orgID: "0000",
    } as any;

    if (event.action !== "exportVirtualCards") {
      throw ApiResponse.invalidRequest("Invalid event action.");
    }

    ctx.logger.verbose("Event trigger for virtual cards export:", { event });

    try {
      await ExportVirtualCards.startExportViaEvent(event as StartExportVirtualCardsEvent, ctx);
    } catch (error) {
      ctx.logger.error("An error occured while processing virtual cards export event.", { error });

      throw ApiResponse.serverError(error);
    }
  }
}
