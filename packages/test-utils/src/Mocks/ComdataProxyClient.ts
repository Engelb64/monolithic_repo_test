// FIXME: Linter issues exposed by refactoring this out of what was originally Mocks.ts. This whole file needs to be refactored and possibly even removed.

import cuid from "cuid";
import * as _ from "lodash";
import moment from "moment";

import {
  CardStatus,
  type ICard,
  type ICardProgramInstance,
  type IComdataCustomerID,
} from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import { type IContext } from "@core/common";
import {
  ComdataSOAP,
  type IAccountBalance,
  type ICardRequest,
  type ICorpayCardsApiRestClient,
  type IGetCardProfileResponse,
  type IGetMultiCardTransactionsHistory,
  type IGetVirtualCardProfileResponse,
  type IMFACardTransactionHistory,
  type IProcessorProxyClient,
} from "@core/processor-client";
import { FakeCorpayCardsApiRestClient } from "@core/processor-client/src/classes/FakeCorpayCardsAPIRestClient";
import type {
  GetCardListingInput,
  GetVirtualCardInfoInput,
  OrderReplacementCardInput,
  UpdateCardProfileInput,
  UpdateCardProfileShippingAddressInput,
} from "@core/processor-client/src/interfaces/IProcessorProxyClient";

export class ProcessorProxyClientFactory {
  static getInstance(options?: IComdataCustomerID): IProcessorProxyClient {
    if (options) {
      return new ComdataProxyClient(options);
    }
    throw new Error("NotImplementedException");
  }

  static getRESTClient = (
    options: IComdataCustomerID & {
      ctx: IContext;
    },
  ): ICorpayCardsApiRestClient => {
    if (options) {
      return new FakeCorpayCardsApiRestClient(options);
    }

    throw new Error("NotImplementedException");
  };
}

export class ComdataProxyClient implements IProcessorProxyClient {
  private options: IComdataCustomerID;

  constructor(options: IComdataCustomerID) {
    this.options = options;
  }

  getProductAvailableFlag(_ctx: IContext, _employeeNumber: string): Promise<string | undefined> {
    return Promise.resolve(undefined);
  }

  cardProfileLimitInquiry(
    _ctx: IContext,
    _referenceID: string,
  ): Promise<ComdataSOAP.IInquireCardProfileLimitsOutput> {
    return Promise.resolve({
      profileLimits: {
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
      },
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

  getRawProfileWithID(
    _ctx: IContext,
    _id: string,
    _idType: "E" | "T",
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    return Promise.resolve({
      cardNumber: "1234567890123456",
      cardDetails: {
        cardFirstName: "MockFirstName",
        cardLastName: "MockLastName",
      },
    } as unknown as ComdataSOAP.IInquireCardV02Output);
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
      cardNumber: "0000000000000000",
      employeeNumber,
      cardSecurityCode: "123",
    });
  }

  getRawProfileWithReferenceID(_ctx: IContext, _referenceID: string): Promise<any> {
    return Promise.reject(new Error("NotImplemented"));
  }

  updateCard(
    _ctx: IContext,
    _referenceID: string,
    _input: ComdataSOAP.IUpdateCardV02PartialInput,
  ): Promise<ComdataSOAP.IUpdateCardV02Output> {
    return Promise.reject(new Error("NotImplemented"));
  }

  activate(_referenceID: string, _ctx: IContext): Promise<{ ResponseCode: string }> {
    return Promise.resolve({ ResponseCode: "00" });
  }

  getCardBalance(_ctx: IContext, _cardOrProgram: ICard | ICardProgramInstance): Promise<number> {
    return Promise.resolve(50000);
  }

  getCardProgramBalance(_ctx: IContext): Promise<IAccountBalance> {
    return Promise.resolve({
      accountBalance: 200000,
      creditLimit: 300000,
    });
  }

  // TODO: update endpoint to pull data from ComData service (which one?)
  getCardSpent(
    _ctx: IContext,
    _referenceID: string,
    _programID: string,
  ): Promise<{ limit: number; spent: number }> {
    return Promise.resolve({
      spent: 0,
      limit: 0,
    });
  }

  getCardStatus(_referenceID: string, _ctx: IContext): Promise<CardStatus> {
    throw new Error("NotImplementedException");
  }

  getCardholderProfileWithReferenceID(
    _ctx: IContext,
    _referenceID: string,
  ): Promise<IGetCardProfileResponse> {
    throw new Error("NotImplementedException");
  }

  getTransactionsMultiAccounts(
    ctx: IContext,
    _cardProgram: ICardProgramInstance,
    options: IGetMultiCardTransactionsHistory,
  ): Promise<IMFACardTransactionHistory> {
    const i2cFormat = "YYYY-MM-DD";
    const today = moment.utc();
    const lastWeek = moment.utc(today).subtract(1, "weeks");
    const lastMonth = moment.utc().subtract(1, "months");
    const old = moment.utc().subtract(3, "months");
    const transactions = [
      {
        ID: "F927077",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F927077",
        balance: 314,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "fake news",
        amount: 1000,
        transactionDate: today.format(i2cFormat),
        postedDate: today.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "1234",
        deviceType: "X",
        transactionType: "00",
        messageType: "0200",
      },
      {
        ID: "F926850",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F926850",
        balance: 3140,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "faker news",
        amount: 1000,
        transactionDate: today.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "122345",
        deviceType: "X",
        transactionType: "00",
        messageType: "0100",
      },
      {
        ID: "F926774",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F926774",
        balance: 3140,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "fake news",
        amount: 4000,
        transactionDate: old.format(i2cFormat),
        postedDate: old.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "122345",
        deviceType: "X",
        transactionType: "00",
        messageType: "0200",
      },
      {
        ID: "F004",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F004",
        balance: 1334,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "fake news",
        amount: 1101,
        transactionDate: lastWeek.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "123425",
        deviceType: "X",
        transactionType: "00",
        messageType: "0100",
      },
      {
        ID: "F005",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F005",
        balance: 314,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "fake news",
        amount: 1111,
        transactionDate: lastMonth.format(i2cFormat),
        postedDate: lastMonth.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "1234566",
        deviceType: "X",
        transactionType: "00",
        messageType: "0200",
      },
      {
        ID: "F006",
        cardReferenceID: "110511853817",
        userID: "59792727497425796a8136a3",
        transID: "F006",
        balance: 314,
        ledgerBalance: 314,
        merchantCode: "4321",
        merchantCategoryCode: "1234",
        location: "downtown",
        description: "fake news",
        amount: 222,
        transactionDate: lastWeek.format(i2cFormat),
        postedDate: lastWeek.format(i2cFormat),
        panSequenceNumber: "00",
        retrievalReferenceNo: "1234569",
        deviceType: "X",
        transactionType: "00",
        messageType: "0722",
      },
    ];
    const mfaTransactionHistory = {
      balance: 50000,
      statementBalance: 50000,
      transactions: [] as any[],
    };
    mfaTransactionHistory.transactions = _.filter(transactions, (t) => {
      const messageType = Card.getMessageType(t.messageType);
      let typeMatch = false;
      if (options.includePreAuth && messageType == "01") {
        typeMatch = true;
      }
      if (options.includeSettled && messageType == "02") {
        typeMatch = true;
      }
      if (options.includeFeeTransactions && messageType == "07") {
        typeMatch = true;
      }
      if (typeMatch) {
        let from = moment.utc("1970-01-01T00:00:00");
        if (options.dateFrom) {
          from = moment.utc(options.dateFrom);
        }
        let to = moment.utc();
        if (options.dateTo) {
          to = moment.utc(options.dateTo);
        }
        return moment.utc(t.transactionDate).isBetween(from, to, "day", "[]");
      } else {
        return false;
      }
    });
    if (_.includes(ctx.user.loginID, "utils")) {
      const utilsTestTransactions = [
        {
          ID: "1",
          cardReferenceID: "326L96W9N2",
          transID: "04C88DDQYW",
          amount: 101,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-19T17:41:08.000Z",
          merchantName: "CENTER ID",
          postedDate: "2021-03-20T08:14:33.000Z",
          description: "COMPUTER SOFTWARE STORES",
          merchantCategoryCode: "5734",
          location: "CENTER ID              +14254548520  WA",
          messageType: "0200",
          merchantCode: "NHIXE2HMUC8MVKH",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88DDQYW|193175|Posted|N",
          transactionType: "00",
        },
        {
          ID: "2",
          cardReferenceID: "323N79L2J3",
          transID: "04C88DJ9XT",
          amount: 50000,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-19T19:42:51.000Z",
          merchantName: "GOOGLE LLC* ADS4574209",
          postedDate: "2021-03-20T08:25:45.000Z",
          description: "ADVERTISING SERVICES",
          merchantCategoryCode: "7311",
          location: "Google LLC* ADS4574209 Mountain View CA",
          messageType: "0200",
          merchantCode: "527021000213076",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88DJ9XT|270753|Posted|N",
          transactionType: "00",
        },
        {
          ID: "3",
          cardReferenceID: "323N79L2J3",
          transID: "04C88D1NS1",
          amount: 12131,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-19T11:03:16.000Z",
          merchantName: "LINKEDIN-623*2943633",
          postedDate: "2021-03-20T08:33:29.000Z",
          description: "ADVERTISING SERVICES",
          merchantCategoryCode: "7311",
          location: "LINKEDIN-623*2943633   LNKD.IN/BILL  CA",
          messageType: "0200",
          merchantCode: "298410000218152",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88D1NS1|960221|Posted|N",
          transactionType: "00",
        },
        {
          ID: "4",
          cardReferenceID: "333U22Y7W9",
          transID: "04C88D5XD2",
          amount: 500,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-19T13:58:08.000Z",
          merchantName: "STARBUCKS CARD EGIFT",
          postedDate: "2021-03-20T14:07:21.000Z",
          description: "POI FUNDING TRANSACTIONS",
          merchantCategoryCode: "6540",
          location: "CS *STARBUCKS EGIFTCAR 800-782-7282  ME",
          messageType: "0200",
          merchantCode: "263741000257506",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88D5XD2|47341|Posted|N",
          transactionType: "00",
        },
        {
          ID: "5",
          cardReferenceID: "323D64Z7R9",
          transID: "04C88DDVL9",
          amount: 500,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-19T17:45:04.000Z",
          merchantName: "STARBUCKS CARD EGIFT",
          postedDate: "2021-03-20T14:07:21.000Z",
          description: "POI FUNDING TRANSACTIONS",
          merchantCategoryCode: "6540",
          location: "CS *STARBUCKS EGIFTCAR 800-782-7282  ME",
          messageType: "0200",
          merchantCode: "263741000257506",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88DDVL9|195743|Posted|N",
          transactionType: "00",
        },
        {
          ID: "6",
          cardReferenceID: "326L43G4V6",
          transID: "04C88F0YFD",
          amount: 102,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-20T22:06:34.000Z",
          merchantName: "CENTER ID",
          postedDate: "2021-03-22T08:31:00.000Z",
          description: "COMPUTER SOFTWARE STORES",
          merchantCategoryCode: "5734",
          location: "CENTER ID              +14254548520  WA",
          messageType: "0200",
          merchantCode: "NHIXE2HMUC8MVKH",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88F0YFD|554349|Posted|N",
          transactionType: "00",
        },
        {
          ID: "7",
          cardReferenceID: "326L96W9N2",
          transID: "04C88F6383",
          amount: 101,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-21T17:39:22.000Z",
          merchantName: "CENTER ID",
          postedDate: "2021-03-22T08:31:01.000Z",
          description: "COMPUTER SOFTWARE STORES",
          merchantCategoryCode: "5734",
          location: "CENTER ID              +14254548520  WA",
          messageType: "0200",
          merchantCode: "NHIXE2HMUC8MVKH",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88F6383|633740|Posted|N",
          transactionType: "00",
        },
        {
          ID: "8",
          cardReferenceID: "323N79L2J3",
          transID: "04C88F5TSM",
          amount: 8134,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-21T17:07:15.000Z",
          merchantName: "DNH*GODADDY.COM",
          postedDate: "2021-03-22T08:44:03.000Z",
          description: "COMPUTER NETWORK/INFORMATION SERVICES",
          merchantCategoryCode: "4816",
          location: "DNH*GODADDY.COM        480-5058855   AZ",
          messageType: "0200",
          merchantCode: "000395700028300",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88F5TSM|629239|Posted|N",
          transactionType: "00",
        },
        {
          ID: "9",
          cardReferenceID: "323D64Z7U6",
          transID: "04C88F8YLF",
          amount: 3017,
          balance: null,
          ledgerBalance: null,
          transactionDate: "2021-03-21T23:50:01.000Z",
          merchantName: "DOORDASH*CHIPOTLE",
          postedDate: "2021-03-22T09:11:59.000Z",
          description: "EATING PLACES, RESTAURANTS",
          merchantCategoryCode: "5812",
          location: "DOORDASH*CHIPOTLE      +16506819470  CA",
          messageType: "0200",
          merchantCode: "1VKWOGBF44BU45L",
          panSequenceNumber: null,
          deviceType: null,
          retrievalReferenceNo: "04C88F8YLF|681660|Posted|N",
          transactionType: "00",
        },
      ];
      mfaTransactionHistory.transactions = utilsTestTransactions;
    }

    return Promise.resolve(mfaTransactionHistory);
  }

  orderNewSupplementaryCard(
    cardRequest: ICardRequest,
    ctx: IContext,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    const cardDetails = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardStatus: cardRequest.cardStatus,
      cardFirstName: cardRequest.firstName,
      cardLastName: cardRequest.lastName,
      profileValue: cardRequest.profileValue,
      profileFlag: cardRequest.profileFlag,
      employeeNumber: cardRequest.employeeNumber,
    };

    const mailingDetails = {
      mailName: cardRequest.shippingAddress?.address1, // This should be the company name
      mailAttentionTo: cardRequest.firstName + " " + cardRequest.lastName,
      mailAddress1: cardRequest.shippingAddress?.address2,
      mailAddress2: cardRequest.shippingAddress?.address3,
      mailCity: cardRequest.shippingAddress?.city,
      mailState: cardRequest.shippingAddress?.state,
      mailZip: cardRequest.shippingAddress?.postalCode,
    };

    const profileLimits = {
      cycleType: ComdataSOAP.CycleType.neverReset,
      transactionDollarLimit: 10,
      transactionQuantityLimit: 5,
      dailyDollarLimit: 6,
      dailyTransactionLimit: 6,
      dailyQuantityLimit: 5,
      cycleDollarLimit: cardRequest.limit, // TODO: Make sure we are setting the right field to set the limit
      cycleTransactionLimit: 20,
      cycleQuantityLimit: 10,
      cycleDay: "01",
    };

    const addCardInput: any = {
      cardDetails,
      profileLimits,
      mailingDetails,
      maskCard: true,
      securityCode: true,
    };

    ctx.logger.info("Ready to call Comdata to issue a credit card", addCardInput);

    let mockToken = cuid();
    mockToken = mockToken.slice(-10).toUpperCase();
    const mockResponse: ComdataSOAP.IAddCardV02Output = {
      response: {
        cardNumber: "556735XXXXXX7344",
        accountCode: "",
        customerId: "",
        cardToken: mockToken,
        employeeNumber: cardRequest.employeeNumber?.slice(-16) || "",
        trackingNumber: "",
        discretionaryData: "",
        responseCode: "000",
        responseDescription: "Success",
      },
    };

    return Promise.resolve(mockResponse);
  }

  async orderReplacementCard(
    ctx: IContext,
    { existingCardReferenceID, cardRequest }: OrderReplacementCardInput,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    try {
      const response = await this.setCardStatus(existingCardReferenceID, CardStatus.Stolen, ctx);
      ctx.logger.info(`Status of the card ${existingCardReferenceID} is set to ${response}.`);
      ctx.logger.info("Going to issue a new replacement card");

      const response2 = await this.orderNewSupplementaryCard(cardRequest, ctx);

      ctx.logger.info("Comdata addCard response", { response: response2 });

      return response2;
    } catch (error) {
      ctx.logger.error(
        `Error occurred while trying to set card status to Stolen for cardReferenceID ${existingCardReferenceID}`,
        error,
      );

      throw error;
    }
  }

  setCardLimit(
    _referenceID: string,
    _ctx: IContext,
    _profileLimits: ComdataSOAP.IProfileLimits,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput> {
    return Promise.resolve({
      responseCode: "00000",
    } as unknown as ComdataSOAP.IUpdateCardProfileLimitsOutput);
  }

  setCardStatus(_referenceID: string, status: CardStatus, _ctx: IContext): Promise<CardStatus> {
    return Promise.resolve(status);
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
    return Promise.resolve();
  }

  getVirtualCardInfo(
    _ctx: IContext,
    _input: GetVirtualCardInfoInput,
  ): Promise<IGetVirtualCardProfileResponse> {
    return Promise.resolve({
      status: "success",
      availableBalance: 10,
      cardNumber: "556766XXXXXX718x",
      cardStatus: "ACTIVE",
      cardToken: "ZZZHHZ4",
      dollarAmount: 10,
      expiryDate: "0821",
      cVC2: "665",
      gLCode1: "5F2336ECA5AD340038D55F75",
      gLCode2: "SOMEBOOKINGID",
      gLCode3: "GLCODE3STRINGVALUE",
      firstName: "Mr",
      lastName: "Booker",
      cardType: "creditVirtual",
    });
  }

  getCardListing(
    _ctx: IContext,
    _input: GetCardListingInput,
  ): Promise<ComdataSOAP.ICardListingV02Output> {
    return Promise.reject(new Error("NotImplemented"));
  }

  getCardVehicleNumber(
    _ctx: IContext,
    _input: { accountCode: string; customerID: string; referenceID: string },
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
}
