import { Utils, type IContext } from "@core/common";

export type ISendMailParams = {
  emails: [string];
  fields: any;
  template: string;
  cc?: [string];
};

export class Emails {
  static async sendMail(ctx: IContext, params: ISendMailParams): Promise<any> {
    const request = Utils.getLambdaServiceRequest("emails", 3, 0, "POST", "/v3.0/sendmail", ctx);
    request.body = params;
    ctx.logger.verbose("Send mails body: ", request.body);
    return request.send();
  }
}
