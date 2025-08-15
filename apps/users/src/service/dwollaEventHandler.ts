import type { Api, IContext } from "@core/common";

import { Dwolla } from "./dwolla";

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
        userID: reimbursementData.user.params.userID,
        fundingSourceID: reimbursementData.user.params.fundingSourceID,
      },
      requestBody: {
        customerID: reimbursementData.user.params.customerID,
      },
    } as unknown as Api.IRequest;
  }
}

class CustomerCreatedHandler implements EventHandler {
  async handle(reimbursementData: any, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    await Dwolla.addDwollaCustomer(request, ctx);
  }
}

class CustomerDeactivatedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    await Dwolla.removeDwollaCustomer(request, ctx);
  }
}

class CustomerFundingSourceAddedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    await Dwolla.addDwollaFundingSource(request, ctx);
  }
}

class CustomerFundingSourceRemovedHandler implements EventHandler {
  async handle(reimbursementData: SNSDwollaEventData, ctx: IContext) {
    const request = RequestMessage.createGeneralRequest(reimbursementData);
    await Dwolla.deleteDwollaFundingSources(request, ctx);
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
      case "customer_funding_source_removed":
        return new CustomerFundingSourceRemovedHandler();
      default:
        throw new Error("Unimplemented event handler");
    }
  }
}
