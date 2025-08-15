import type * as IA from "@intacct/intacct-sdk";

import type { IContext } from "@core/common";

import IntacctClient from "../../lib/clients/IntacctClient";
import type { MockedIntacctLibClient } from "./MockedIntacctLibClient";

export class FakeIntacctClient extends IntacctClient {
  client: any;

  constructor() {
    super({} as any);
  }

  setClient(client: MockedIntacctLibClient) {
    this.client = client;
  }

  async callAPIExtended(
    request: IA.Functions.IFunction,
    ctx: IContext,
  ): Promise<IA.Xml.Response.Result> {
    return await this.callAPI(request, ctx);
  }
}
