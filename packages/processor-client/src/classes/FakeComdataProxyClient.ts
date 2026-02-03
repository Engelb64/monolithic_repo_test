import _ from "lodash";

import {
  CardStatus,
  ShippingMethod,
  type ICard,
  type ICardProgramInstance,
  type IComdataCustomerID,
  type IProfileLimits,
} from "@core/cards-sdk";
import { CANADIAN_POSTAL_CODE_REGEX, Utils as CommonUtils, type IContext } from "@core/common";

import type {
  ICardRequest,
  IGetCardProfileResponse,
  IGetMultiCardTransactionsHistory,
  IMFACardTransactionHistory,
  IMFACardTransactionHistoryTransaction,
  IProcessorProxyClient,
} from "..";
import type { ComdataSOAP } from "../interfaces/ComdataSOAP";
import type { IAccountBalance } from "../interfaces/IAccountBalance";
import type { IGetVirtualCardProfileResponse } from "../interfaces/IGetVirtualCardProfileResponse";
import type {
  GetCardListingInput,
  GetVirtualCardInfoInput,
  OrderReplacementCardInput,
  UpdateCardProfileInput,
  UpdateCardProfileShippingAddressInput,
} from "../interfaces/IProcessorProxyClient";
import { getCardStatus } from "./utils";

type TransactionMessageType = {
  MessageType: string;
  ResponseCode: string;
  TransactionType: string;
};

type CardAmountLimits = {
  LimitAvailable: number;
  LimitHold: number;
  LimitUsed: number;
};

const profileLimitsSample: ComdataSOAP.IProfileLimits = {
  openCloseFlag: "O",
  productAvailableFlag: "Y",
  transactionDollarLimit: "100000",
  transactionQuantityLimit: 99,
  dailyDollarLimit: "100000",
  dailyQuantityLimit: 999,
  dailyTransactionLimit: 99,
  cycleDollarLimit: "100000",
  cycleQuantityLimit: 9999,
  cycleTransactionLimit: 999,
  cycleType: "M",
  cycleDay: "01",
};

const trimLine = (line: string) => {
  return line?.trim() || "";
};

export class FakeComdataProxyClient implements IProcessorProxyClient {
  private options: IComdataCustomerID;

  private useNewLockingMechanism: boolean;

  constructor(
    options: IComdataCustomerID,
    {
      useNewLockingMechanism,
    }: {
      useNewLockingMechanism: boolean;
    },
  ) {
    this.options = options;
    this.useNewLockingMechanism = useNewLockingMechanism;
  }

  getProductAvailableFlag(_ctx: IContext, _employeeNumber: string): Promise<string | undefined> {
    return Promise.resolve(undefined);
  }

  static getCardStatus(card: any): CardStatus {
    const cardDetails = card.cardDetails || card;

    if (!cardDetails) {
      return CardStatus.Open;
    }

    if (cardDetails.cardStatus) {
      return getCardStatus(cardDetails.cardStatus, {
        cardBlockReasonCode: cardDetails.cardBlockReasonCode,
        productAvailableFlag: undefined,
      });
    }

    return cardDetails.statusCode;
  }

  cardProfileLimitInquiry(
    _ctx: IContext,
    _referenceID: string,
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput> {
    return Promise.resolve({
      profileLimits: profileLimitsSample,
      responseCode: "00",
      responseDescription: "",
      responseUtil: {
        accountCode: this.options.accountCode,
        customerId: this.options.customerID,
        discretionaryData: "discretionaryData",
        productCode: "10000",
        trackingNumber: "42",
      },
    });
  }

  getCardholderProfileWithReferenceID(
    _ctx: IContext,
    _referenceID: string,
  ): Promise<IGetCardProfileResponse> {
    throw new Error("Method not implemented.");
  }

  getCardStatus(_referenceID: string, _ctx: IContext): Promise<CardStatus> {
    throw new Error("Method not implemented.");
  }

  activate(_referenceID: string, _ctx: IContext): Promise<{ ResponseCode: string }> {
    return Promise.resolve({ ResponseCode: "00" });
  }

  getCardBalance(_ctx: IContext, _cardOrProgram: ICard | ICardProgramInstance): Promise<number> {
    return Promise.resolve(5000000);
  }

  getVirtualCardInfo(
    _ctx: IContext,
    { cardToken }: GetVirtualCardInfoInput,
  ): Promise<IGetVirtualCardProfileResponse> {
    // get card status
    const virtualCard: IGetVirtualCardProfileResponse = {
      status: CardStatus.Open,
      cardNumber: "0000 0000 0000 0000",
      cardToken,
      cardStatus: CardStatus.Open,
      firstName: "CARDHOLDER",
      lastName: "SYNTHETIC",
      cardType: "creditVirtual",
      cVC2: "000",
      expiryDate: "1230",
      dollarAmount: 100,
      gLCode1: "gLCode1",
      gLCode2: "gLCode2",
      gLCode3: "gLCode3",
      availableBalance: 100,
    };

    return Promise.resolve(virtualCard);
  }

  async getCardVehicleNumber(
    _ctx: IContext,
    _card: {
      accountCode: string;
      customerID: string;
      referenceID: string;
    },
  ): Promise<string> {
    return Promise.resolve("VVV1234");
  }

  async getCustomerIdListing(
    _ctx: IContext,
    _accountCode: string[],
    _customerID: string[],
  ): Promise<ComdataSOAP.ICustIdListingOutput | null> {
    return Promise.resolve(null);
  }

  async getCardSpent(
    ctx: IContext,
    _referenceID: string,
    _programID: string,
  ): Promise<{ limit: number; spent: number }> {
    try {
      const limits = await this.getCardAvailableBalance();

      return { spent: limits.LimitUsed + limits.LimitHold, limit: limits.LimitAvailable };
    } catch (error) {
      ctx.logger.error("FAILED: Unable to getCardAvailableBalance in getCardSpent request", {
        error,
      });

      throw error;
    }
  }

  getRawProfileWithID(
    _ctx: IContext,
    _id: string,
    _idType: "E" | "T",
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    return Promise.resolve({
      cardNumber: "0000 0000 0000 0000",
      cardDetails: {},
      amountLimits: {},
    } as ComdataSOAP.IInquireCardV02Output);
  }

  getCardSecurityCode(
    _ctx: IContext,
    employeeNumber: string,
    _cardExpiration: string,
  ): Promise<ComdataSOAP.IInquireCardSecurityCodeOutput> {
    return Promise.resolve({
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      discretionaryData: "discretionaryData",
      trackingNumber: "42",
      cardNumber: "0000 0000 0000 0000",
      employeeNumber,
      cardSecurityCode: "123",
    });
  }

  getTransactionsMultiAccounts(
    _ctx: IContext,
    _cardProgram: ICardProgramInstance,
    _options: IGetMultiCardTransactionsHistory,
  ): Promise<IMFACardTransactionHistory> {
    const transactions: IMFACardTransactionHistoryTransaction[] = [];

    return Promise.resolve({
      balance: 0,
      statementBalance: 0,
      transactions,
    });
  }

  orderNewSupplementaryCard(
    cardRequest: ICardRequest,
    ctx: IContext,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    const misc = `${ctx.env}:${cardRequest.employeeNumber}`;
    const misc1 = misc.slice(0, 15);
    const misc2 = misc.slice(15);
    const employeeNumber = cardRequest.employeeNumber?.slice(-16);
    const shippingMethod =
      (cardRequest.shippingMethod?.toLowerCase() as ShippingMethod) ?? ShippingMethod.Standard;

    const addCardInput: ComdataSOAP.IAddCardV02Input = {
      cardDetails: {
        accountCode: cardRequest.comdataID!.accountCode,
        customerId: cardRequest.comdataID!.customerID,
        cardStatus: cardRequest.cardStatus!,
        cardFirstName: cardRequest.firstName,
        cardLastName: cardRequest.lastName,
        profileValue: cardRequest.profileValue!,
        profileFlag: cardRequest.profileFlag!,
        employeeNumber: employeeNumber!,
        miscellaneous1: misc1,
        miscellaneous2: misc2,
      },
      maskCardFlag: "Y",
    };

    if (cardRequest.billingAddress) {
      addCardInput.mailingDetails = {
        mailName: trimLine(cardRequest.billingAddress.address1), // This should be the company name
        mailAttentionTo: cardRequest.firstName + " " + cardRequest.lastName,
        mailAddress1: trimLine(cardRequest.billingAddress.address2!),
        mailAddress2: trimLine(cardRequest.billingAddress.address3!),
        mailCity: trimLine(cardRequest.billingAddress.city),
        mailState: trimLine(cardRequest.billingAddress.state),
        mailZip: trimLine(cardRequest.billingAddress.postalCode),
      };
    }

    if (addCardInput.cardDetails.cardStatus === "B") {
      addCardInput.cardDetails.cardBlockReasonCode = "400";
    }

    if (addCardInput.mailingDetails && shippingMethod === ShippingMethod.Priority) {
      addCardInput.mailingDetails.mailMethod = "1";
      // Override for Canada to use FedEx International Priority ("9")
      if (CANADIAN_POSTAL_CODE_REGEX.test(addCardInput.mailingDetails.mailZip)) {
        addCardInput.mailingDetails.mailMethod = "9";
      }
    }

    const card: any = {
      accountCode: cardRequest.comdataID!.accountCode,
      customerId: cardRequest.comdataID!.customerID,
      discretionaryData: "discretionaryData",
      trackingNumber: "42",
      cardNumber: "0000 0000 0000 0000",
      employeeNumber,
      responseCode: "00",
      responseDescription: "OK",
      cardToken: `TEST-${CommonUtils.newID().slice(0, 8)}`,
    };

    return Promise.resolve({ response: card });
  }

  async orderReplacementCard(
    ctx: IContext,
    { existingCardReferenceID, cardRequest }: OrderReplacementCardInput,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    try {
      const targetStatus: CardStatus = CardStatus.Stolen;

      // Just try to set the cardStatus to Stolen and handle the error if it was already
      let currentStatus: CardStatus | "X";
      try {
        currentStatus = await this.setCardStatus(existingCardReferenceID, targetStatus, ctx);
      } catch (error) {
        // @ts-expect-error missing type
        if (error.statusCode === 409) {
          ctx.logger.warn(`Card ${existingCardReferenceID} is already set to a terminal status`);
          currentStatus = "X";
        } else {
          throw error;
        }
      }

      ctx.logger.info(
        `Status of the card ${existingCardReferenceID} is set to ${currentStatus}. Issuing replacement card.`,
      );

      const newCard = await this.orderNewSupplementaryCard(cardRequest, ctx);

      // Just log the cardDetails so we don't leak too much information in our logs
      ctx.logger.info("Comdata addCard cardDetails", newCard);

      return newCard;
    } catch (error) {
      ctx.logger.error(
        `Error occurred while trying to reorder cardReferenceID ${existingCardReferenceID}`,
        { error },
      );

      throw error;
    }
  }

  setCardLimit(
    _referenceID: string,
    _ctx: IContext,
    _profileLimits: IProfileLimits,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput> {
    const response = {
      responseUtil: {
        accountCode: this.options.accountCode,
        customerId: this.options.customerID,
        discretionaryData: "discretionaryData",
        trackingNumber: "42",
        productCode: 10000,
      },
      responseCode: "00",
      responseDescription: "OK",
    };

    return Promise.resolve(response as unknown as ComdataSOAP.IUpdateCardProfileLimitsOutput);
  }

  getCardListing(
    _ctx: IContext,
    _input: GetCardListingInput,
  ): Promise<ComdataSOAP.ICardListingV02Output> {
    return Promise.resolve({
      records: {
        card: [],
      },
    } as unknown as ComdataSOAP.ICardListingV02Output);
  }

  getCardProgramBalance(_ctx: IContext): Promise<IAccountBalance> {
    return Promise.resolve({
      accountBalance: 100000,
      creditLimit: 100000,
    });
  }

  setCardStatus(_referenceID: string, status: CardStatus, _ctx: IContext): Promise<CardStatus> {
    return Promise.resolve(status);
  }

  updateCard(
    _ctx: IContext,
    referenceID: string,
    _input: ComdataSOAP.IUpdateCardV02PartialInput,
  ): Promise<ComdataSOAP.IUpdateCardV02Output> {
    return Promise.resolve({
      response: {
        accountCode: this.options.accountCode,
        customerId: this.options.customerID,
        discretionaryData: "discretionaryData",
        trackingNumber: "42",
        cardNumber: "0000 0000 0000 0000",
        employeeNumber: referenceID,
        cardToken: referenceID,
        responseCode: "00",
        responseDescription: "OK",
      },
    });
  }

  updateCardProfile(_ctx: IContext, _input: UpdateCardProfileInput): Promise<void> {
    return Promise.resolve();
  }

  unenrollCard(_ctx: IContext, _referenceID: string): Promise<void> {
    return Promise.resolve();
  }

  updateCardProfileShippingAddress(
    _ctx: IContext,
    _input: UpdateCardProfileShippingAddressInput,
  ): Promise<void> {
    throw new Error("NotImplementedException");
  }

  public static createProfileLimits(
    limit: number,
    cycleType: ComdataSOAP.IProfileLimits["cycleType"],
  ): ComdataSOAP.IProfileLimits {
    const dollarLimit = _.toString(limit / 100); // Dollars
    const profileLimits: ComdataSOAP.IProfileLimits = {
      ...profileLimitsSample,
      transactionDollarLimit: dollarLimit,
      dailyDollarLimit: dollarLimit,
      cycleDollarLimit: dollarLimit,
      cycleType,
    };

    return profileLimits;
  }

  static convertTransactionType(
    transactionType: string,
    reversalFlag: string,
    // @ts-expect-error these parameters don't match signatures
  ): TransactionMessageType {
    switch (transactionType) {
      case "Authorized":
        return {
          TransactionType: "00",
          MessageType: reversalFlag == "N" ? "0100" : "0400",
          ResponseCode: "00",
        };
      case "Posted":
        return {
          TransactionType: "00",
          MessageType: "0200",
          ResponseCode: "00",
        };
      case "Credit":
        return {
          TransactionType: "20",
          MessageType: "0200",
          ResponseCode: "00",
        };
      case "Declined":
        return {
          TransactionType: "GC",
          MessageType: "0100",
          ResponseCode: "61",
        };
    }
  }

  private getCardAvailableBalance(): Promise<CardAmountLimits> {
    const cardLimits: CardAmountLimits = {
      LimitAvailable: 10000,
      LimitHold: 0,
      LimitUsed: 0,
    };

    return Promise.resolve(cardLimits);
  }
}
