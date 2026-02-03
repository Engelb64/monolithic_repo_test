import type { IContext } from "@core/common";

import type { IComdataVirtualSOAP } from "../interfaces/IComdataVirtualSOAP";
import type { IMasterCardSoapClient } from "../interfaces/IMasterCardSoapClient";
import { CreditAPIBase, type IBusinessException } from "./CreditAPIBase";

export class ComdataVirtualAPI extends CreditAPIBase {
  public constructor(ctx: IContext) {
    super(ctx, "comdataVirtual");
  }

  public async makeSOAPRequest(methodName: string, params: any): Promise<any> {
    const client = await this.createClient<IMasterCardSoapClient>();
    return super.forwardSOAPRequest(client, methodName, params);
  }

  public async getVirtualCardDetails(
    params: IComdataVirtualSOAP.IGetVirtualCardDetailsListInput,
  ): Promise<IComdataVirtualSOAP.IGetVirtualCardDetailsListOutput> {
    return this.makeSOAPRequest("getVirtualCardDetailList", params);
  }

  // Not used for
  protected getError(err: any): IBusinessException {
    return this.maskErrorCredentials(err);
  }
}
