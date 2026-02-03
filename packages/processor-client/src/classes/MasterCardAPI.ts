import _ from "lodash";

import type { IContext } from "@core/common";

import type { IMasterCardSOAP } from "../interfaces/IMasterCardSOAP";
import type { IMasterCardSoapClient } from "../interfaces/IMasterCardSoapClient";
import { CreditAPIBase, type IBusinessException } from "./CreditAPIBase";

export class MasterCardAPI extends CreditAPIBase {
  public constructor(ctx: IContext) {
    super(ctx, "mastercard");
  }

  public async makeSOAPRequest(methodName: string, params: any): Promise<any> {
    const client = await this.createClient<IMasterCardSoapClient>();
    return super.forwardSOAPRequest(client, methodName, params);
  }

  public async updateMasterCard(
    params: IMasterCardSOAP.IUpdateMasterCardInput,
  ): Promise<IMasterCardSOAP.IUpdateMasterCardOutput> {
    return this.makeSOAPRequest("updateMasterCard", params);
  }

  protected getError(err: any): IBusinessException {
    if (err) {
      const response = _.get(err, "response");
      if (response) {
        const body = _.get(err, "root.Envelope.Body");
        if (body) {
          // need to traverse below name of response object to get the error
          // {
          //	  "xxxxMasterCardResponse": IMasterCardSOAP.IResponse
          // }
          let error: IBusinessException | undefined;
          _.forIn(body, (value: IMasterCardSOAP.IResponse) => {
            if (value.errorCode) {
              error = {
                statusCode: CreditAPIBase.GetHttpStatusCode({
                  messageCode: value.errorCode,
                  message: "",
                }),
                messageCode: value.errorCode,
                message: `Fault: ${value.errorMessage}`,
              };
            }
          });

          return this.maskErrorCredentials(error);
        }
      }
      return this.maskErrorCredentials(err);
    }
    // @ts-expect-error these parameters don't match signatures
    return null;
  }
}
