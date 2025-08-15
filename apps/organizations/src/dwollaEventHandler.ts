import type { Api, IContext } from "@core/common";

import { API } from "./api";

type SQSDwollaEventData<T> = {
  isActive: boolean;
  params: T;
};

export type SNSDwollaEventData = {
  email: SQSDwollaEventData<any>;
  organization: SQSDwollaEventData<any>;
  user: SQSDwollaEventData<any>;
};

type EventHandler = {
  handle(reimbursementData: SNSDwollaEventData, ctx: IContext): Promise<any>;
};

class RequestMessage {
  static createGeneralRequest(reimbursementData: SNSDwollaEventData) {
    return {
      pathParams: {
        organizationID: reimbursementData.organization?.params.organizationID,
      },
      requestBody: {
        customerID: reimbursementData.organization?.params.customerID,
      },
    } as unknown as Api.IRequest;
  }
}

class CustomerCreatedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    return await API.addDwollaCustomer(request, ctx);
  }
}

class CustomerDeactivatedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    return await API.orphanDwollaCustomer(request, ctx);
  }
}

class CustomerFundingSourceAddedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    return await API.addDwollaFundingSource(request, ctx);
  }
}

export class DwollaEventHandlerFactory {
  static create(topic: string): EventHandler {
    switch (topic) {
      case "customer_created":
        return new CustomerCreatedHandler();
      case "customer_deactivated":
        return new CustomerDeactivatedHandler();
      case "customer_funding_source_added":
        return new CustomerFundingSourceAddedHandler();
      default:
        throw new Error("Unimplemented event handler");
    }
  }
}
