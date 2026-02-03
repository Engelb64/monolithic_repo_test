import { randomBytes } from "crypto";
import _ from "lodash";

import {
  CardStatus,
  ShippingMethod,
  type ICard,
  type ICardProgramInstance,
  type IComdataCustomerID,
} from "@core/cards-sdk";
import { CANADIAN_POSTAL_CODE_REGEX, CIDError, type IAddress, type IContext } from "@core/common";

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
import type { IComdataVirtualSOAP } from "../interfaces/IComdataVirtualSOAP";
import type { IGetVirtualCardProfileResponse } from "../interfaces/IGetVirtualCardProfileResponse";
import type { IMasterCardSOAP } from "../interfaces/IMasterCardSOAP";
import type {
  GetCardListingInput,
  GetVirtualCardInfoInput,
  OrderReplacementCardInput,
  UpdateCardProfileInput,
  UpdateCardProfileShippingAddressInput,
} from "../interfaces/IProcessorProxyClient";
import { ComdataAPI } from "./ComdataAPI";
import { ComdataVirtualAPI } from "./ComdataVirtualAPI";
import { i2cMsg } from "./i2cmsg";
import { MasterCardAPI } from "./MasterCardAPI";
import { getCardStatus } from "./utils";

export const CardStatusMap = {
  [CardStatus.IssuedInactive]: "B",
  [CardStatus.Open]: "A",
  [CardStatus.Lost]: "L",
  [CardStatus.Stolen]: "S",
  [CardStatus.NoWithdrawals]: "B",
  [CardStatus.Closed]: "X",
  [CardStatus.LostCardNotCaptured]: "L",
  [CardStatus.StolenCardNotCaptured]: "S",
  [CardStatus.Inactive]: "B",
  [CardStatus.Reissued]: null,
  [CardStatus.FraudBlocked]: "B",
};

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

export class ComdataProxyClient implements IProcessorProxyClient {
  private options: IComdataCustomerID;

  /** Use new locking mechanism enabled via the release-new-locking-mechanism feature flag */
  private useNewLockingMechanism: boolean;

  constructor(
    options: IComdataCustomerID,
    {
      useNewLockingMechanism,
    }: {
      /** Use new locking mechanism enabled via the release-new-locking-mechanism feature flag */
      useNewLockingMechanism: boolean;
    },
  ) {
    this.options = options;
    this.useNewLockingMechanism = useNewLockingMechanism;
  }

  static getCanonicalPhoneNumber(phoneNumber: string): string {
    return phoneNumber.replace(/[^0-9]/g, "");
  }

  static getStatus(
    card: ComdataSOAP.IInquireCardV02Output,
    { productAvailableFlag }: { productAvailableFlag: string | undefined },
  ): CardStatus {
    const { cardDetails } = card;
    return getCardStatus(cardDetails.cardStatus, {
      cardBlockReasonCode: cardDetails.cardBlockReasonCode,
      productAvailableFlag,
    });
  }

  async getCustomerIdListing(ctx: IContext, accountCodes: string[], customerIds: string[]) {
    try {
      const comdata = new ComdataAPI(ctx);

      const response = await comdata.customerIdListing(accountCodes, customerIds, 0);
      return response;
    } catch (err) {
      ctx.logger.error("Failed to get expiration date from Comdata", { error: err });
      return null;
    }
  }

  async cardProfileLimitInquiry(ctx: IContext, referenceID: string) {
    const api = new ComdataAPI(ctx);

    const inquireCardInput: ComdataSOAP.IInquireCardV02Input = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardIdentifierType: "T",
      cardIdentifier: referenceID,
    };
    const card = await api.cardInquiry(inquireCardInput);

    return await api.cardProfileLimitInquiry(
      this.options.accountCode,
      this.options.customerID,
      card.cardDetails.employeeNumber,
    );
  }

  async activate(referenceID: string, ctx: IContext): Promise<{ ResponseCode: string }> {
    const updateCardInput: ComdataSOAP.IUpdateCardV02PartialInput = {
      cardDetails: {
        cardStatus: "A",
        employeeNumber: referenceID,
      },
    };

    try {
      await this.updateCard(ctx, referenceID, updateCardInput);

      return { ResponseCode: "00" };
    } catch (error) {
      ctx.logger.error("error in setCardStatus (activate) request to Comdata", { error });

      throw error;
    }
  }

  async getCardBalance(
    ctx: IContext,
    cardOrProgram: ICard | ICardProgramInstance,
  ): Promise<number> {
    // @ts-expect-error type doesn't exist
    const isCard = !!cardOrProgram.cardReferenceID;

    if (isCard) {
      const card = cardOrProgram as ICard;
      const limits = await this.getCardAvailableBalance(card.cardReferenceID, ctx);

      return limits.LimitAvailable;
    } else {
      const balance = await this.getCardProgramBalance(ctx);

      return balance.creditLimit - balance.accountBalance;
    }
  }

  async getVirtualCardInfo(
    ctx: IContext,
    { cardToken, accountCode, customerID }: GetVirtualCardInfoInput,
  ): Promise<IGetVirtualCardProfileResponse> {
    // get card status
    const input: IComdataVirtualSOAP.IGetVirtualCardDetailsListInput = {
      acctCustidList: {
        acctCustidElement: {
          accountCode,
          custId: customerID,
        },
      },
      status: "ACTIVE",
      cardTokenList: cardToken,
      maskCard: true,
    };

    ctx.logger.info('sending "getVirtualCardInfo" request to server', input);
    const api = new ComdataVirtualAPI(ctx);

    try {
      const cardInfo = await api.getVirtualCardDetails(input);

      if (_.isEmpty(cardInfo.card)) {
        throw new Error("getVirtualCardInfo returned zero cards");
      }

      const card = cardInfo.card?.[0];
      const virtualCard: IGetVirtualCardProfileResponse = {
        status: card.status,
        cardNumber: card.cardNumber,
        cardToken: card.cardToken,
        cardStatus: card.status,
        firstName: card.cardHolder.firstName,
        lastName: card.cardHolder.lastName,
        cardType: "creditVirtual",
        cVC2: card.cVC2,
        expiryDate: card.expirationMMYY,
        dollarAmount: card.dollarAmount,
        gLCode1: card.gLCode1,
        gLCode2: card.gLCode2,
        gLCode3: card.gLCode3,
        availableBalance: card.availableBalance,
      };

      return virtualCard;
    } catch (error) {
      ctx.logger.error('error in "getVirtualCardInfo" request', { error });

      throw error;
    }
  }

  // TODO: update endpoint to pull data from ComData service (which one?)
  async getCardSpent(
    ctx: IContext,
    referenceID: string,
    _programID: string,
  ): Promise<{ limit: number; spent: number }> {
    try {
      const limits = await this.getCardAvailableBalance(referenceID, ctx);

      return { spent: limits.LimitUsed + limits.LimitHold, limit: limits.LimitAvailable };
    } catch (error) {
      ctx.logger.error("FAILED: Unable to getCardAvailableBalance in getCardSpent request", {
        error,
      });

      throw error;
    }
  }

  async getProductAvailableFlag(
    ctx: IContext,
    employeeNumber: string,
  ): Promise<string | undefined> {
    const api = new ComdataAPI(ctx);

    const { profileLimits } = await api.cardProfileLimitInquiry(
      this.options.accountCode,
      this.options.customerID,
      employeeNumber,
    );
    return profileLimits.productAvailableFlag;
  }

  async getCardStatus(referenceID: string, ctx: IContext): Promise<CardStatus> {
    // get card status
    const input: ComdataSOAP.IInquireCardV02Input = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardIdentifierType: "T", // token
      cardIdentifier: referenceID,
      maskCardFlag: "Y",
    };

    ctx.logger.info('sending "cardInquiry" request to server', input);
    const api = new ComdataAPI(ctx);

    try {
      const card = await api.cardInquiry(input);
      const { profileLimits } = await api.cardProfileLimitInquiry(
        this.options.accountCode,
        this.options.customerID,
        card.cardDetails.employeeNumber,
      );

      return ComdataProxyClient.getStatus(card, {
        productAvailableFlag: profileLimits.productAvailableFlag,
      });
    } catch (error) {
      ctx.logger.error('error in "cardInquiry" request', { error });

      throw error;
    }
  }

  async getCardVehicleNumber(
    ctx: IContext,
    {
      accountCode,
      customerID,
      referenceID,
    }: {
      accountCode: string;
      customerID: string;
      referenceID: string;
    },
  ): Promise<string> {
    const input: ComdataSOAP.IInquireCardV02Input = {
      accountCode,
      customerId: customerID,
      cardIdentifierType: "T",
      cardIdentifier: referenceID,
    };

    ctx.logger.info('sending "cardInquiry" request to server', input);
    const api = new ComdataAPI(ctx);

    try {
      const card = await api.cardInquiry(input);

      return card.cardDetails.vehicleNumber;
    } catch (error) {
      ctx.logger.error('error in "cardInquiry" request', CIDError.exposeErrorProperties(error));

      throw error;
    }
  }

  getRawProfileWithID(
    ctx: IContext,
    id: string,
    idType: "E" | "T",
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    const inquireCardInput: ComdataSOAP.IInquireCardV02Input = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardIdentifierType: idType,
      cardIdentifier: id,
    };

    const api = new ComdataAPI(ctx);
    return api.cardInquiry(inquireCardInput);
  }

  /** Get Comdata card profile by cardToken */
  async getCardholderProfileWithReferenceID(
    ctx: IContext,
    referenceID: string,
  ): Promise<IGetCardProfileResponse> {
    const output = await this.getRawProfileWithID(ctx, referenceID, "T");
    const { cardDetails, mailingDetails, cardNumber } = output;
    const mailDetails = mailingDetails;
    const hasAttn = !!mailDetails!.mailAttentionTo;

    let productAvailableFlag: string | undefined = undefined;
    if (this.useNewLockingMechanism) {
      productAvailableFlag = await this.getProductAvailableFlag(ctx, cardDetails.employeeNumber);
    }

    return {
      cardNumber,
      status: ComdataProxyClient.getStatus(output, { productAvailableFlag }),
      firstName: cardDetails.cardFirstName,
      lastName: cardDetails.cardLastName,
      cardType: "credit",
      cardProgramID: `${cardDetails.accountCode}|${cardDetails.customerId}`,
      cellNumber: "",
      email: "",
      expiryDate: cardDetails.cardExpiration,
      shippingAddress: {
        address1: hasAttn ? mailDetails!.mailAttentionTo : mailDetails!.mailAddress1,
        address2: hasAttn ? mailDetails!.mailAddress1 : mailDetails!.mailAddress2,
        address3: hasAttn ? (mailDetails?.mailAddress2 ?? "") : "",
        city: mailingDetails!.mailCity,
        state: mailingDetails!.mailState,
        postalCode: mailingDetails!.mailZip,
        country: mailingDetails!.mailCountry,
      },
    };
  }

  async getTransactionsMultiAccounts(
    ctx: IContext,
    cardProgram: ICardProgramInstance,
    options: IGetMultiCardTransactionsHistory,
  ): Promise<IMFACardTransactionHistory> {
    const readPage = async (): Promise<
      IMFACardTransactionHistoryTransaction[] | ComdataSOAP.IRtTransactionRecordV03[]
    > => {
      const startDate = ComdataAPI.getComdataDateTime(options.dateFrom);
      const endDate = ComdataAPI.getComdataDateTime(options.dateTo);
      const transactionStatuses: ComdataSOAP.ITransactionStatuses = {
        transactionStatus: [],
      };
      const status = transactionStatuses.transactionStatus;
      let selectionDateType: "Posted" | "Transaction";
      let sortByDateType: "Posted" | "Transaction";

      if (options.includePreAuth && options.includeSettled && options.rawResults) {
        status.push("Authorized", "Posted", "Credit");
        selectionDateType = "Transaction";
        sortByDateType = "Transaction";
      } else if (options.includePreAuth) {
        status.push("Authorized");
        selectionDateType = "Transaction";
        sortByDateType = "Transaction";
      } else if (options.includeSettled) {
        status.push("Posted", "Credit");
        selectionDateType = "Posted";
        sortByDateType = "Posted";
      }

      const rtthCriteria: ComdataSOAP.IRealTimeTransactionHistoryCriteria = {
        accountCode: cardProgram.comdataID!.accountCode,
        selectionDateType: selectionDateType!,
        sortByDateType: sortByDateType!,
        startDate: startDate.date,
        endDate: endDate.date,
        transactionStatuses: {
          transactionStatus: status,
        },
      };

      const transactions: IMFACardTransactionHistoryTransaction[] = [];
      const rawResults: ComdataSOAP.IRtTransactionRecordV03[] = [];
      const pageNbr = 1;
      const api = new ComdataAPI(ctx);

      ctx.logger.info(
        "getTransactionsMultiAccounts: calling RealTimeTransactionHistoryC03:",
        rtthCriteria,
      );
      const rtthOutput: ComdataSOAP.IRealTimeTransactionHistoryV03Output =
        await api.realTimeTransactionHistory(rtthCriteria, pageNbr);

      ctx.logger.info("RTTH finished", {
        rtthCriteria,
        pageNbr,
        pageCount: rtthOutput.pageCount,
        recordCount: rtthOutput.recordCount,
      });

      // if the page requested is greater than the number of available pages then the last available page is returned
      // so just skip the page if options.page > rtthOutput.pageCount
      let recordNumber = 0;
      if (pageNbr <= rtthOutput.pageCount && rtthOutput.recordCount > 0) {
        for (const r of rtthOutput.records.RtTransactionRecordV03) {
          if (options.rawResults) {
            rawResults.push(r);
          } else {
            ctx.logger.verbose("getTransactionsMultiAccounts: Comdata record:", r);
            const transactionType = ComdataProxyClient.convertTransactionType(
              r.transactionStatus,
              r.reversalFlag,
            );

            const transaction = {
              ID: (recordNumber++).toString().padStart(7, "0"),
              cardReferenceID: r.employeeNumber,
              transID: r.idMatchNumber,
              amount: i2cMsg.i2cAmountToPennies(
                (r.postedDate ? r.postedAmount : r.preAuthAmount).toString(),
              ),
              balance: Number.NaN,
              ledgerBalance: Number.NaN,
              transactionDate: ComdataAPI.getISODateString(r.transactionDate, r.transactionTime),
              merchantName: r.merchantName || r.acceptLocation.slice(0, 25).trim(),
              postedDate: ComdataAPI.getISODateString(r.postedDate, r.postedTime),
              description: r.mccDescription,
              merchantCategoryCode: r.mccNumber,
              location: r.acceptLocation,
              messageType: transactionType.MessageType,
              merchantCode: r.acceptorId,
              panSequenceNumber: "",
              deviceType: "",
              retrievalReferenceNo: `${r.idMatchNumber}|${r.approvalCode}|${r.transactionStatus}|${r.reversalFlag}`,
              transactionType: transactionType.TransactionType,
            } satisfies IMFACardTransactionHistoryTransaction;

            transactions.push(transaction);
          }
        }
      } else {
        ctx.logger.info("getTransactionsMultiAccounts: no results returned");
      }

      if (options.rawResults) {
        return rawResults;
      }

      return transactions;
    };

    try {
      const transactions = await readPage();

      return {
        balance: 0,
        statementBalance: 0,
        transactions,
      };
    } catch (error) {
      ctx.logger.error("getTransactionsMultiAccounts: FAILED:", { error });

      throw error;
    }
  }

  async orderNewSupplementaryCard(
    cardRequest: ICardRequest,
    ctx: IContext,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    const api = new ComdataAPI(ctx);
    const misc = `${ctx.env}:${cardRequest.employeeNumber}`;
    const misc1 = misc.slice(0, 15);
    const misc2 = misc.slice(15);

    // Generate a random employee number with a specific format so that user could have more than 1 card in provisioning
    const employeeNumber = `CIDP${randomBytes(6).toString("hex")}`;
    const shippingMethod =
      (cardRequest.shippingMethod?.toLowerCase() as ShippingMethod) ?? ShippingMethod.Standard;

    // eslint-disable-next-line unicorn/consistent-function-scoping
    const trimLine: (line: string) => string = (line: string) => {
      return line?.trim() || "";
    };

    const addCardInput: ComdataSOAP.IAddCardV02Input = {
      cardDetails: {
        accountCode: cardRequest.comdataID!.accountCode,
        customerId: cardRequest.comdataID!.customerID,
        cardStatus: cardRequest.cardStatus!,
        cardFirstName: cardRequest.firstName,
        cardLastName: cardRequest.lastName,
        profileValue: cardRequest.profileValue!,
        profileFlag: cardRequest.profileFlag!,
        employeeNumber,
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

    ctx.logger.info("Ready to call Comdata to issue a credit card", addCardInput);

    try {
      return await api.addCardV02(addCardInput);
    } catch (error) {
      ctx.logger.error("error in addCard request to Comdata", { error });

      throw error;
    }
  }

  async orderReplacementCard(
    ctx: IContext,
    { existingCardReferenceID, cardRequest }: OrderReplacementCardInput,
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    try {
      const targetStatus: CardStatus = CardStatus.Stolen;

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

  async setCardLimit(
    referenceID: string,
    ctx: IContext,
    profileLimits: ComdataSOAP.IProfileLimits,
  ): Promise<ComdataSOAP.IUpdateCardProfileLimitsOutput> {
    // updateCustomerProfileLimits

    const requestUtil: any = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      productCode: 10000, // As per Comdata 10000 opens it for all products
    };

    const updateCustomerProfileLimitsInput: ComdataSOAP.IUpdateCardProfileLimitsInput = {
      requestUtil,
      empNumCardNumFlag: "E",
      empNumCardNumValue: referenceID,
      profileLimits,
    };

    ctx.logger.info(
      "Going to call Comdata to update the credit card limit",
      updateCustomerProfileLimitsInput,
    );

    const api = new ComdataAPI(ctx);

    try {
      const response = await api.cardProfileLimitUpdateRequest(updateCustomerProfileLimitsInput);

      ctx.logger.info("Comdata update card limit response", response);

      return response;
    } catch (error) {
      ctx.logger.error("error in update card limit request to Comdata", { error });

      throw error;
    }
  }

  async getCardListing(
    ctx: IContext,
    {
      accountCode,
      customerId,
      maskCardFlag = "Y",
      maxRows,
      pageNumber,
      status,
    }: GetCardListingInput,
  ): Promise<ComdataSOAP.ICardListingV02Output> {
    const params: ComdataSOAP.ICardListingV02Input = {
      acctCustidList: {
        acctCustidElement: {
          accountCode,
          custIdList: { customerId },
        },
      },
      maskCardFlag,
      maxRows,
      pageNumber,
    };

    if (status) {
      params.status = status;
    }

    const api = new ComdataAPI(ctx);

    return await api.cardListing(params);
  }

  async getCardProgramBalance(ctx: IContext): Promise<IAccountBalance> {
    const api = new ComdataAPI(ctx);

    const { accountCode } = this.options;
    ctx.logger.info("getCardProgramBalance: calling availableCreditInquiry");
    return await api.availableCreditInquiry(accountCode).then((credit) => {
      const accounts = credit.ArrayOfAvailableCreditInquiryRecords.AvailableCreditInquiryRecords;
      const account = accounts.find((a) => a.accountCode == accountCode);
      if (account?.accountBalance && account.creditLimit) {
        return {
          accountBalance: i2cMsg.i2cAmountToPennies(account.accountBalance.toString()),
          creditLimit: i2cMsg.i2cAmountToPennies(account.creditLimit.toString()),
        };
      } else {
        ctx.logger.error("getCardProgramBalance: FAILED:", {
          accountCode,
          account,
        });
        const statusCode = account!.responseCode == "99999" ? 409 : 404;

        throw {
          message: `getCardProgramBalance: FAILED: Account not found for accountCode ${accountCode}`,
          statusCode,
        };
      }
    });
  }

  async setCardStatus(referenceID: string, status: CardStatus, ctx: IContext): Promise<CardStatus> {
    // convert to i2c-status
    const statusCode =
      this.useNewLockingMechanism && status === CardStatus.Inactive
        ? CardStatusMap[CardStatus.Open]
        : CardStatusMap[status]!;
    if (!statusCode) {
      throw new Error(`illegal status passed ${status}`);
    }

    const updateCardInput: ComdataSOAP.IUpdateCardV02PartialInput = {
      cardDetails: {
        cardStatus: statusCode,
      },
    };

    const api = new ComdataAPI(ctx);

    await this.updateCard(ctx, referenceID, updateCardInput);

    const inquireCardInput: ComdataSOAP.IInquireCardV02Input = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardIdentifierType: "T",
      cardIdentifier: referenceID,
    };
    const card = await api.cardInquiry(inquireCardInput);

    let newStatus: CardStatus;
    if (this.useNewLockingMechanism) {
      const { profileLimits, responseUtil } = await api.cardProfileLimitInquiry(
        this.options.accountCode,
        this.options.customerID,
        card.cardDetails.employeeNumber,
      );

      const limitRequest: ComdataSOAP.IUpdateCardProfileLimitsInput = {
        requestUtil: responseUtil,
        empNumCardNumFlag: "E",
        empNumCardNumValue: card.cardDetails.employeeNumber,
        profileLimits: {
          ...profileLimits,
          productAvailableFlag: status === CardStatus.Inactive ? "N" : "Y",
        },
      };

      await api.cardProfileLimitUpdateRequest(limitRequest);

      const { profileLimits: updatedProfileLimits } = await api.cardProfileLimitInquiry(
        this.options.accountCode,
        this.options.customerID,
        card.cardDetails.employeeNumber,
      );
      newStatus = ComdataProxyClient.getStatus(card, {
        productAvailableFlag: updatedProfileLimits.productAvailableFlag,
      });
    } else {
      newStatus = ComdataProxyClient.getStatus(card, { productAvailableFlag: undefined });
    }
    ctx.logger.info("Comdata setCardStatus response", { newStatus });

    return newStatus;
  }

  updateCard(
    ctx: IContext,
    referenceID: string,
    input: ComdataSOAP.IUpdateCardV02PartialInput,
  ): Promise<ComdataSOAP.IUpdateCardV02Output> {
    const basicInput: ComdataSOAP.IUpdateCardV02Input = {
      cardIdentifierType: "T",
      cardIdentifier: referenceID,
      cardDetails: {
        accountCode: this.options.accountCode,
        customerId: this.options.customerID,
      },
      maskCardFlag: "Y",
    };

    const updateCardInput: ComdataSOAP.IUpdateCardV02Input = _.merge(input, basicInput);

    const api = new ComdataAPI(ctx);
    return api.updateCard(updateCardInput);
  }

  async updateCardProfile(
    ctx: IContext,
    { referenceID, profile, cardFormat }: UpdateCardProfileInput,
  ): Promise<void> {
    // update card
    let mailingDetails; // undefined is legal here

    const address: IAddress | undefined = profile.billingAddress;
    if (address && cardFormat !== "virtual") {
      mailingDetails = {
        mailAttentionTo: profile.firstName + " " + profile.lastName,
        mailAddress1: address.address1,
        mailAddress2: address.address2,
        mailCity: address.city,
        mailState: address.state,
        mailZip: address.postalCode,
        mailCountry: address.country,
      };
    }

    // here we're trying to decide if want to use UpdateMasterCard or UpdateCardV2
    // UpdateCardV2 works faster, but does not support some settings (does not work for Canada)
    if (profile.phone || profile.emailAddress || address?.country === "CA") {
      const updateCardInput: IMasterCardSOAP.IUpdateMasterCardInput = {
        cardIdentifierType: "T",
        cardIdentifier: referenceID,
        cardDetails: {
          accountCode: this.options.accountCode,
          custId: this.options.customerID,
          mailingDetails,
        },
        options: {
          maskCard: true,
        },
      };

      if (ComdataProxyClient.isComdataCompatibleFormat(profile.emailAddress, ctx)) {
        updateCardInput.cardDetails.cardholderEmail = profile.emailAddress;
      }

      if (profile.phone) {
        updateCardInput.cardDetails.mobilePhoneNumber = ComdataProxyClient.getCanonicalPhoneNumber(
          profile.phone,
        );

        if (!_.isNil(profile.fraudEnrolled))
          updateCardInput.cardDetails.alertServiceFlag = profile.fraudEnrolled;
      }

      const api = new MasterCardAPI(ctx);

      try {
        await api.updateMasterCard(updateCardInput);

        ctx.logger.info("MasterCard card address updated successfully.");
      } catch (error) {
        ctx.logger.error("error in updateCard request to MasterCard", { error });
        throw error;
      }
    } else {
      const updateCardInput: ComdataSOAP.IUpdateCardV02PartialInput = {
        mailingDetails,
      };

      try {
        await this.updateCard(ctx, referenceID, updateCardInput);

        ctx.logger.info("Comdata card address updated successfully.");
      } catch (error) {
        ctx.logger.error("error in updateCard request to Comdata", { error });

        throw error;
      }
    }
  }

  async unenrollCard(ctx: IContext, referenceID: string): Promise<void> {
    const updateCardInput: IMasterCardSOAP.IUpdateMasterCardInput = {
      cardIdentifierType: "T",
      cardIdentifier: referenceID,
      cardDetails: {
        accountCode: this.options.accountCode,
        custId: this.options.customerID,
        alertServiceFlag: false,
      },
      options: {
        maskCard: true,
      },
    };

    const api = new MasterCardAPI(ctx);

    try {
      await api.updateMasterCard(updateCardInput);

      ctx.logger.info(`Card ${referenceID} unenrolled successfully.`);
    } catch (error) {
      ctx.logger.error(`Error in unenrollCard for ${referenceID}`, { error });

      throw error;
    }
  }

  updateCardProfileShippingAddress(
    _ctx: IContext,
    _input: UpdateCardProfileShippingAddressInput,
  ): Promise<void> {
    throw new Error("NotImplementedException");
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

  getCardSecurityCode(ctx: IContext, employeeNumber: string, cardExpiration: string) {
    const api = new ComdataAPI(ctx);

    const input: ComdataSOAP.IInquireCardSecurityCodeInput = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      // @ts-expect-error these parameters don't match signatures
      maskCardFlag: null,
      cardExpirationDate: cardExpiration,
      empNumCardNumFlag: "E",
      empNumCardNumValue: employeeNumber,
      // @ts-expect-error these parameters don't match signatures
      discretionaryData: undefined,
      // @ts-expect-error these parameters don't match signatures
      trackingNumber: undefined,
    };

    return api.getCardSecurityCode(input);
  }

  private async getCardAvailableBalance(
    referenceID: string,
    ctx: IContext,
  ): Promise<CardAmountLimits> {
    const input: ComdataSOAP.IInquireCardV02Input = {
      accountCode: this.options.accountCode,
      customerId: this.options.customerID,
      cardIdentifierType: "T", // token
      cardIdentifier: referenceID,
      maskCardFlag: "Y",
    };

    ctx.logger.info("getCardAvailableBalance: calling cardInquiry...", input);
    const api = new ComdataAPI(ctx);

    const card: ComdataSOAP.IInquireCardV02Output = await api.cardInquiry(input);
    const cardLimits: CardAmountLimits = {
      LimitAvailable: i2cMsg.i2cAmountToPennies(
        card.amountLimits.cycleAmountLimitAvailable.toString(),
      ),
      LimitHold: i2cMsg.i2cAmountToPennies(card.amountLimits.cycleAmountLimitHold.toString()),
      LimitUsed: i2cMsg.i2cAmountToPennies(card.amountLimits.cycleAmountLimitUsed.toString()),
    };

    return cardLimits;
  }

  // This check is added for this JIRA fix https://centerid.atlassian.net/browse/CV3-6229
  static isComdataCompatibleFormat(emailAddress: string, ctx: IContext) {
    const regex = /(^[^\s@.]+@[^\s@]+)|(^[^\s@]+\.[^\s@+]+@[^\s@]+)/;
    /*
			First part of regula expression (^[^\s@\.]+@[^\s@]+)
				1. any character but space, @ or . repeated 1 or more times
				2. @ character
				3. any character but space or @ repeated 1 or more times.
									| => OR
			Second part of regular expression (^[^\s@]+\.[^\s@+]+@[^\s@]+)
				1. start of line ^
				3. any character but space, @ repeated one or more times
				3. dot character .
				4. any character but space, @ , +, . repeated one or more times
				5. @ character
				6. any character but space, @ repeated one or more times
		 */

    if (regex.test(emailAddress)) {
      ctx.logger.verbose(`User email ${emailAddress} is in Comdata compatible format.`);
      return true;
    }

    return false;
  }
}
