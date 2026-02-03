import type { ICardTransactionElement, ICardTransactionEventEnvelope } from "@core/comdata";
import { Utils, type IContext } from "@core/common";

import { i2cMsg } from "./i2cmsg";

type TransactionMessageType = {
  Date: string;
  IsSettle: boolean;
  MessageType: string;
  ResponseCode: string;
  Time: string;
  TransactionType: string;
};

function splitDateTime(dateTime: string): { date: string; time: string } {
  const parts = dateTime.split(" ");
  const time = parts[1]?.slice(0, 8) ?? "";
  const date = parts[0]?.slice(0, 10) ?? "";
  return { date, time };
}

export class NotificationConverter {
  public static webhookToI2C(
    envelope: ICardTransactionEventEnvelope,
    ctx?: IContext,
  ): i2cMsg.INotifyEventAdvance | null {
    const { content, userID, customer } = envelope;
    const transactionMessageType = NotificationConverter.convertTransactionType(content, ctx);

    if (!transactionMessageType) return null;

    // Reversal Flags: "N" | "Y" | "C" | "X" | "P" | "R"
    //   "N" amount is positive, sign needs to be flipped
    //   "Y" amount is positive, sign is correct
    //   "C" amount is negative, sign needs to be flipped
    //   "R" amount is negative, sign needs to be flipped
    //   "X" amount is positive, sign is correct
    //   "P" amount is negative, sign needs to be flipped
    // So we reverse the sign on everything except "X" and "Y"
    const amountSign: number = ["Y", "X"].includes(content.reversalFlag) ? 1 : -1;
    const amount: number = i2cMsg.i2cAmountToPennies(
      (transactionMessageType.IsSettle ? content.postedAmount : content.preAuthAmount).toString(),
    );
    const date: string = transactionMessageType.Date;
    const time: string = transactionMessageType.Time;

    const transactionFingerprint = NotificationConverter.getFingerprint(content);
    const notification: i2cMsg.INotifyEventAdvance = {
      Header: {
        Id: Utils.newID(),
        UserId: userID,
        // @ts-expect-error this doesn't match function signature
        Password: undefined,
        MessageCreationDateTime: new Date().toString(),
      },

      Transaction: {
        NotificationEventId: "",
        MessageType: transactionMessageType.MessageType,
        Date: date,
        Time: time,
        Additional: {
          Data1: content.card.misc1,
          Data2: content.card.misc2,
        },
        CardAcceptor: {
          MerchantCode: content.pos.acceptorId,
          NameAndLocation: content.pos.acceptLocation,
          MerchantName: content.merchant.name,
          MerchantAddressLine1: content.merchant.address?.addressLine1,
          MerchantAddressLine2: content.merchant.address?.addressLine2,
          MerchantCity: content.merchant.address?.city,
          MerchantState: content.merchant.address?.state,
          MerchantZipCode: content.merchant.address?.zip,
          MCC: content.merchant.mcc,
          EntryDescription: content.pos.entryDescription,
          DeviceType: content.pos.entryType.toString(),
          AcquirerId: content.acquirerId,
        },
        // Let's just pack everything in here...
        TransactionId: `${content.card.token}|${content.idMatchNumber}|${content.approvalCode}|${content.type}|${content.reversalFlag}|${date}|${time}|${amount}`,
        TransactionFingerprint: transactionFingerprint,
        TransactionType: transactionMessageType.TransactionType,
        RequestedAmount: amountSign * i2cMsg.i2cAmountToPennies(content.preAuthAmount.toString()),
        RetrievalReferenceNo: content.postControlNumber?.toString(10), // Note: repurpose i2c's RetrievalReferenceNo to store the Comdata postControlNumber
        TransactionAmount: amountSign * amount,
        TransactionResponseCode: transactionMessageType.ResponseCode,
        InterchangeFee: 0,
        PANEntryMode: content.pos.entryDescription, // Note: this is also now in CardAcceptor.entryDescription
        AuthorizationCode: content.approvalCode?.toString() || "",
        NetworkId: "Comdata",
        TransferID: content.idMatchNumber,
      },
      Card: {
        CardNo: "5XXX-XXXX-XXXX-" + content.card.cardLastFour,
        CardProgramID: `${customer.accountNumber}|${customer.id}`,
        CardReferenceID: content.card.token,
        CustomerId: customer.id,
        LastName: `${content.card.cardHolderFirstName} ${content.card.cardHolderLastName}`,
        CardStatus: "ACTIVE",
      },
    };

    return notification;
  }

  // Map Comdata's transactionType and reversalFlag to a similar i2c construct
  //   i2c ResponseCode:
  //     "00": Approved
  //     "13": Invalid Amount
  //     "61": Exceeds Withdraw Limit
  //   i2c TransactionType:
  //     "00": POS Purchase
  //     "20": Purchase Return
  static convertTransactionType(
    element: ICardTransactionElement,
    ctx?: IContext,
  ): TransactionMessageType | null {
    switch (element.type) {
      case "AUTHORIZATION":
      case "AUTHORIZED PURCHASE RETURN":
      case "PRE_AUTHORIZATION":
      case "REVERSAL": {
        // C and R are reversals of a POST, so treat them like a CREDIT
        if (["C", "R"].includes(element.reversalFlag)) {
          const { date, time } = splitDateTime(element.transactionTime);
          return {
            TransactionType: "20",
            MessageType: "0200",
            ResponseCode: "00",
            Date: date,
            Time: time,
            IsSettle: true,
          };
        }

        const isPartial: boolean = element.reversalFlag == "P";
        const isReversal: boolean = element.reversalFlag != "N";
        const { date, time } = splitDateTime(element.authorizationTime);
        // Comdata is sending Partial Reversals with the full Authorized amount. Map these to an appropriate ResponseCode that the
        // transaction handler in the Expense service will ignore. We can treat these as regular reversals if Comdata fixed the issue.
        return {
          TransactionType: "00",
          MessageType: isReversal ? "0400" : "0100",
          ResponseCode: isPartial ? "13" : "00",
          Date: date,
          Time: time,
          IsSettle: false,
        };
      }

      case "FORCE POST":
      case "POST": {
        const { date, time } = splitDateTime(element.transactionTime);
        return {
          TransactionType: "00",
          MessageType: "0200",
          ResponseCode: "00",
          Date: date,
          Time: time,
          IsSettle: true,
        };
      }

      case "CREDIT": {
        const { date, time } = splitDateTime(element.transactionTime);
        return {
          TransactionType: "20",
          MessageType: "0200",
          ResponseCode: "00",
          Date: date,
          Time: time,
          IsSettle: true,
        };
      }

      case "DECLINE": {
        const { date, time } = splitDateTime(element.transactionTime);
        return {
          TransactionType: "00",
          MessageType: "0100",
          ResponseCode: "61",
          Date: date,
          Time: time,
          IsSettle: false,
        };
      }
      case "EXPIRE": {
        return null;
      }
      default: {
        ctx?.logger.warn(`Encountered unknown element type: ${String(element.type)}`);
        return null;
      }
    }
  }

  // gets unique (hopefully) transaction fingerprint
  static getFingerprint(element: ICardTransactionElement): string {
    const components = [
      element.type,
      element.approvalCode,
      element.preAuthAmount,
      element.postedAmount,
      element.idMatchNumber,
      element.reversalFlag,
      element.transactionTime,
      element.authorizationTime,
      element.card.token,
      element.pos.acceptorId,
    ];

    const fingerprint = Buffer.from(components.join("|")).toString("base64");
    return fingerprint;
  }
}
