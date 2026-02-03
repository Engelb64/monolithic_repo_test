import _ from "lodash";

import { notificationRecipientKeys, ReimbursementEventType } from "@core/center-sdk";
import type { IContext } from "@core/common";

import { SNSPublisher } from "./SNSPublisher";
import {
  DwollaEvent,
  type CurrencyCode,
  type IEventData,
  type IReimbursementParams,
  type SNSDwollaEventData,
  type TDwollaEvent,
} from "./types";

const CURRENCY_SIGNS: { [key in CurrencyCode]?: string } = {
  USD: "$",
  EUR: "€",
} as const;

export class DwollaEventHandler {
  public reimbursementData: SNSDwollaEventData;

  constructor(eventData: IEventData) {
    this.reimbursementData = {
      user: {
        isActive: false,
        params: {},
      },
      organization: {
        isActive: false,
        params: {},
      },
      email: {
        isActive: true,
        params: this.populateEmailParams(eventData),
      },
    };
  }

  private populateEmailParams = ({
    users,
    notificationType,
    timestamp,
    organization,
    fundingSource,
    transfer,
    fmUsers,
  }: IEventData): IReimbursementParams => {
    const recipients = users?.map((user) => _.pick(user, notificationRecipientKeys)) ?? [];

    const fmRecipients = fmUsers?.map((user) => _.pick(user, notificationRecipientKeys)) ?? [];

    const [customer] = recipients;
    const customerName = `${customer?.firstName ?? ""} ${customer?.lastName ?? ""}`.trim();
    const fmCustomerName = `${fmRecipients?.[0]?.firstName ?? ""} ${
      fmRecipients?.[0]?.lastName ?? ""
    }`.trim();
    const [cardProgram] = organization.cardPrograms;

    const emailParams: IReimbursementParams = {
      notificationType,
      recipients,
      fmRecipients,
      fmCustomerName,
      customerName,
      spenderCustomerName: customerName,
      timestamp,
      organizationName: organization.name,
      orgID: organization.ID,
      accountCode: cardProgram?.comdataID?.accountCode ?? "A-000",
      ...(fundingSource && {
        bankAccountNickName: fundingSource.name,
        financialInstitutionName: fundingSource.bankName,
        spenderBankAccountNickName: fundingSource.name,
        spenderFinancialInstitutionName: fundingSource.bankName,
      }),
      ...(transfer && {
        totalBatchedTransferAmount: `${CURRENCY_SIGNS[transfer.currencyCode]}${(
          transfer.totalAmount / 100
        ).toFixed(2)}`,
        spenderBatchedTransferAmount: `${CURRENCY_SIGNS[transfer.currencyCode]}${(
          transfer.totalAmount / 100
        ).toFixed(2)}`,
      }),
    };

    return emailParams;
  };

  private handleCustomerCreated = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.AccountCreated;
  };

  private handleCustomerVerified = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.AccountVerified;
  };

  private handleCustomerSuspended = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.AccountSuspended;
  };

  private handelCustomerVerificationDocumentNeeded = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.VerificationDocRequired;
  };

  private handleCustomerVerificationDocumentUploaded = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.VerificationDocUploaded;
  };

  private handelCustomerVerificationDocumentApproved = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.VerificationDocApproved;
  };

  private handelCustomerVerificationDocumentFailed = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.VerificationDocFailed;
  };

  private handleFundingSourceAdded = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.FundingSourceAdded;
  };

  private handleFundingSourceRemoved = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.FundingSourceRemoved;
  };

  private handleFundingSourceVerified = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.FundingSourceVerified;
  };

  private handleMicroDepositsInitiated = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.MicroDepositsInitiated;
  };

  private handleMicroDepositsCompleted = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.MicroDepositsCompleted;
  };

  private handleMicroDepositsFailed = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.MicroDepositsFailed;
  };

  private handleCustomerTransferCreated = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.PaymentInitiated;
  };

  private handleCustomerTransferCancelled = () => {
    // will be considered for future use
  };

  private handleCustomerTransferFailed = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.PaymentUnsuccessful;
  };

  private handleCustomerTransferCompleted = () => {
    this.reimbursementData.email.params.eventType = ReimbursementEventType.PaymentSuccessful;
  };

  private eventHandlers: Record<TDwollaEvent, false | (() => void)> = {
    [DwollaEvent.CUSTOMER_ACTIVATED]: false,
    [DwollaEvent.CUSTOMER_BANK_TRANSFER_CANCELLED]: false,
    [DwollaEvent.CUSTOMER_BANK_TRANSFER_COMPLETED]: false,
    [DwollaEvent.CUSTOMER_BANK_TRANSFER_CREATED]: false,
    [DwollaEvent.CUSTOMER_BANK_TRANSFER_CREATION_FAILED]: false,
    [DwollaEvent.CUSTOMER_BANK_TRANSFER_FAILED]: false,
    [DwollaEvent.CUSTOMER_CREATED]: this.handleCustomerCreated,
    [DwollaEvent.CUSTOMER_FUNDING_SOURCE_ADDED]: this.handleFundingSourceAdded,
    [DwollaEvent.CUSTOMER_FUNDING_SOURCE_REMOVED]: this.handleFundingSourceRemoved,
    [DwollaEvent.CUSTOMER_FUNDING_SOURCE_UNVERIFIED]: false,
    [DwollaEvent.CUSTOMER_FUNDING_SOURCE_UPDATED]: false,
    [DwollaEvent.CUSTOMER_FUNDING_SOURCE_VERIFIED]: this.handleFundingSourceVerified,
    [DwollaEvent.CUSTOMER_MICRODEPOSITS_ADDED]: this.handleMicroDepositsInitiated,
    [DwollaEvent.CUSTOMER_MICRODEPOSITS_COMPLETED]: this.handleMicroDepositsCompleted,
    [DwollaEvent.CUSTOMER_MICRODEPOSITS_FAILED]: this.handleMicroDepositsFailed,
    [DwollaEvent.CUSTOMER_MICRODEPOSITS_MAXATTEMPTS]: false,
    [DwollaEvent.CUSTOMER_SUSPENDED]: this.handleCustomerSuspended,
    [DwollaEvent.CUSTOMER_TRANSFER_CANCELLED]: this.handleCustomerTransferCancelled,
    [DwollaEvent.CUSTOMER_TRANSFER_COMPLETED]: this.handleCustomerTransferCompleted,
    [DwollaEvent.CUSTOMER_TRANSFER_CREATED]: this.handleCustomerTransferCreated,
    [DwollaEvent.CUSTOMER_TRANSFER_FAILED]: this.handleCustomerTransferFailed,
    [DwollaEvent.CUSTOMER_VERIFICATION_DOCUMENT_APPROVED]:
      this.handelCustomerVerificationDocumentApproved,
    [DwollaEvent.CUSTOMER_VERIFICATION_DOCUMENT_FAILED]:
      this.handelCustomerVerificationDocumentFailed,
    [DwollaEvent.CUSTOMER_VERIFICATION_DOCUMENT_NEEDED]:
      this.handelCustomerVerificationDocumentNeeded,
    [DwollaEvent.CUSTOMER_VERIFICATION_DOCUMENT_UPLOADED]:
      this.handleCustomerVerificationDocumentUploaded,
    [DwollaEvent.CUSTOMER_VERIFIED]: this.handleCustomerVerified,
  } as const;

  public publish = async (topic: TDwollaEvent, ctx: IContext) => {
    const handler = this.eventHandlers[topic];
    if (!handler) {
      if (handler === undefined) {
        ctx.logger.warn(`No handler for unrecognized dwolla event: ${topic}`);
      }
      return;
    }
    handler();
    await SNSPublisher.publishDwollaEvent(this.reimbursementData, ctx);
  };
}
