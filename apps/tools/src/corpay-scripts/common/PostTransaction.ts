import type { IWebhook } from "@core/center-sdk";
import type { ICardTransactionElement, IEventHeader } from "@core/comdata";
import { Utils } from "@core/common";

import { Invoker } from "../../utils/Invoker";

export const postTransaction = async (data: IWebhook, env = "stage") => {
  const element = data.elements[0]!;

  // Our de-duplication logic relies on transactionTime milliseconds, that AC29 data source does not provide
  // We have to add random milliseconds here to be able to create multiple expenses with the same idMatchNumber
  const transactionTime = `${element.transactionTime}.${Date.now()
    .toString()
    .slice(-6)}${Math.round(Math.random() * 999)}`;

  const body: IEventHeader<ICardTransactionElement> = {
    creationTime: transactionTime,
    event: "card-transaction-events",
    id: Utils.newID(),
    metadata: {
      change: "card-transaction",
      changeTime: transactionTime,
      changeType: "UPDATE",
      isRestored: true,
    },
    customer: {
      id: data.customerId,
      accountNumber: data.accountCode,
    },
    elements: [
      {
        acquirerId: element.acquirerId,
        idMatchNumber: element.idMatchNumber,
        approvalCode: element.approvalCode,
        authorizationTime: element.authorizationTime || transactionTime,
        bin: element.bin,
        card: element.card,
        merchant: element.merchant,
        pos: {
          acceptLocation: element.pos.acceptLocation,
          acceptorId: element.pos.acceptorId,
          entryDescription: "",
          entryType: element.pos.entryType || 0,
        },
        expirationDate: element.expirationDate,
        postControlNumber: element.postControlNumber,
        postedAmount: element.postedAmount / 100,
        preAuthAmount: element.preAuthAmount / 100,
        reversalFlag: element.reversalFlag,
        transactionTime,
        type: element.type,
        declineCode: element.declineCode,
        declineMessage: element.declineMessage,
        correctiveAction: element.correctiveAction,
      },
    ],
  };

  const invoke = new Invoker("transactions", "stable", env);

  await invoke.send("POST", "/v3.1/card/transaction", { body });
};
