import { Injectable } from "@nestjs/common";

import {
  FuelSummary,
  IExpense,
  IItemSummary,
  MessageSource,
  MessageSources,
  ReceiptType,
  ReceiptTypes,
  SmartReceiptsExpenseEnrichment,
  type ISmartReceiptsRecord,
  type ITravelData,
} from "@core/center-sdk";
import { CIDError } from "@core/common";
import { AppLogger, type ContextDto } from "@core/nestjs-shared";

import { SmartReceiptsSchema } from "../dynamodb/dynamodb.repository";
import { DynamoDBService } from "../dynamodb/dynamodb.service";
import { placeholderValueTxt, Rule } from "../rules/consts";
import { RULES_MAP } from "../rules/rulesLists";
import {
  convertToDollars,
  getReceiptTypeByMerchantCategoryCode,
  hasDisallowedMerchant,
  hasGoodEnoughDescriptions,
  hasGoodZoomDescriptions,
  matchAgainstRegexPatterns,
  validatedAndGetLevel2Data,
} from "./helpers";

type BasicInfo = {
  expenseID: string;
  hasForex: boolean;
  hasLevel2TravelDataInExpense: boolean;
  hasTMCData: boolean;
  isExpenseEvent: boolean;
  isTravelData: boolean;
  messageSource: MessageSource;
  orgID: string;
  receiptType: ReceiptType;
  data?: ISmartReceiptsRecord;
  force?: boolean;
};

@Injectable()
export class PreprocessorService {
  constructor(
    private readonly logger: AppLogger,
    private readonly dynamo: DynamoDBService,
  ) {}

  public unwrapMessage(
    ctx: ContextDto,
    rawMessage: ISmartReceiptsRecord | SmartReceiptsExpenseEnrichment,
  ): BasicInfo {
    this.logger.verbose(ctx, "Extracting basic data", { data: rawMessage });
    const force = !!rawMessage?.force;
    const messageSource = rawMessage.event?.source ?? MessageSources.UNKNOWN;
    const isExpenseEvent = messageSource === MessageSources.EXPENSES;
    const dataToProcess =
      isExpenseEvent && "data" in rawMessage
        ? (rawMessage.data as IExpense)
        : (rawMessage as ISmartReceiptsRecord);
    const { orgID, merchantData, merchant, ID: expenseID } = dataToProcess;
    const merchantSummary =
      typeof merchant === "object" ? { ...merchantData, ...merchant } : { ...merchantData };
    let mcc;
    if ("categoryCode" in merchantSummary) {
      mcc = merchantSummary?.categoryCode;
    }
    let receiptType: ReceiptType = ReceiptTypes.GENERAL;
    let hasForex,
      hasLevel2TravelDataInExpense,
      hasTMCData = false;
    receiptType = getReceiptTypeByMerchantCategoryCode(mcc);
    if (isExpenseEvent && "fields" in dataToProcess) {
      const { fields } = dataToProcess as IExpense;
      const { forex: forexFields } = fields ?? {};
      const { billingCurrency, exchangeRate } = forexFields ?? {};
      hasForex = !!billingCurrency && !!exchangeRate;
      const { booking: travelBookingFields } = dataToProcess?.fields?.travel ?? {};
      hasTMCData = !!travelBookingFields?.tmc?.hasTMC;
      hasLevel2TravelDataInExpense = !!travelBookingFields?.transaction?.hasLevel2;
    } else if (!isExpenseEvent && "level2Data" in dataToProcess) {
      const { level2Data } = dataToProcess;
      const { forex: forexDetails } = level2Data ?? {};
      const [forexL2Data] = forexDetails ?? [];
      const { foreignAmount } = forexL2Data ?? {};
      hasForex = !!foreignAmount;
    }
    if (!orgID) {
      throw new Error("OrgID is missing");
    }
    const isTravelData =
      receiptType === ReceiptTypes.AIRFARE || receiptType === ReceiptTypes.VEHICLE_RENTAL;
    return {
      receiptType,
      orgID,
      hasForex,
      isTravelData,
      expenseID: expenseID ?? "",
      messageSource,
      isExpenseEvent,
      hasLevel2TravelDataInExpense,
      hasTMCData,
      force,
    };
  }

  public async run(
    ctx: ContextDto,
    entity: ISmartReceiptsRecord | SmartReceiptsExpenseEnrichment,
  ): Promise<{
    entity: ISmartReceiptsRecord;
    rules: Rule[];
    force?: boolean;
    previousEntity?: SmartReceiptsSchema | null | undefined;
  }> {
    const msg = structuredClone(entity);
    const unwrappedData = this.unwrapMessage(ctx, msg);
    const {
      receiptType,
      messageSource,
      orgID,
      expenseID,
      isExpenseEvent,
      isTravelData,
      hasForex,
      force,
    } = unwrappedData;
    const oldRecord = await this.getOldData(ctx, expenseID, orgID!);
    this.logger.verbose(ctx, "Old record", { oldRecord });
    if (force) {
      // Takes note of the force flag; this is particularly useful for debugging expenses that have been approved or archived
      this.logger.warn(ctx, "Forcing data processing", { entity, oldRecord });
    }
    const oldReceiptType = oldRecord?.receiptType;
    let preprocessedEntity: ISmartReceiptsRecord;
    switch (messageSource) {
      case MessageSources["EXPENSE-CORRELATOR"]:
        preprocessedEntity = this.handleExpenseCorrelatorEvent({
          ctx,
          previousEntity: oldRecord,
          dataToProcess: msg as ISmartReceiptsRecord,
        });
        this.logger.verbose(ctx, "Post-handleExpenseCorrelatorEvent", { data: preprocessedEntity });
        break;
      case MessageSources["EXPENSES"]:
        preprocessedEntity = this.normalizeExpenseEvent({
          ctx,
          previousEntity: oldRecord,
          dataToProcess: msg as SmartReceiptsExpenseEnrichment,
          basicInfo: unwrappedData,
        });
        this.logger.verbose(ctx, "Post-normalizeExpenseEvent", { data: preprocessedEntity });

        break;
      default:
        this.logger.error(ctx, `Invalid message source: ${messageSource}`);
        throw new Error("Invalid message source");
    }

    // compare old and new data - identify why expense is sending a different MCC
    if (oldReceiptType && isExpenseEvent && oldReceiptType !== receiptType) {
      this.logger.error(
        ctx,
        `Receipt type do not match:{ oldReceiptType: ${oldReceiptType}, receiptType: ${receiptType}}`,
      );
    }
    // set default; can be overridden after analyzeDescriptions
    preprocessedEntity.hasValidDescriptions = false;
    preprocessedEntity.receiptType = receiptType;
    preprocessedEntity.hasForex = hasForex;
    preprocessedEntity.hasDisallowedMerchant = false;

    const { receiptData, merchantData, travelData } = preprocessedEntity;
    // travel data
    if (isTravelData) {
      if (!travelData) {
        const projectedNewTravelData = this.projectCurrentTravelData(ctx, preprocessedEntity);
        preprocessedEntity.travelData = projectedNewTravelData;
      }
      if (oldRecord) {
        const travelDataToUse = this.projectCurrentTravelDataToUseIfOldDataExists(
          ctx,
          oldRecord,
          preprocessedEntity,
        );
        if (travelDataToUse) preprocessedEntity.travelData = travelDataToUse;
      }
    }

    try {
      if (
        receiptData &&
        Array.isArray(receiptData?.items) &&
        receiptData?.items?.length > 0 &&
        merchantData
      ) {
        // accounting for the case where taxes can exist in BOTH the 9006 tax record as well as product record
        let totalItemTaxes = 0;
        let totalRecordTaxes = 0;
        for (let itemIndex = 0; itemIndex < receiptData.items.length; itemIndex++) {
          // covering case where there may be multiple tax items, then removing tax item
          const item = receiptData.items[itemIndex];

          if (matchAgainstRegexPatterns(item!.description, [/TAX/i])) {
            totalItemTaxes += item!.totalAmount;
            receiptData.items.splice(itemIndex, 1);
            itemIndex--;
          } else {
            if (!isExpenseEvent) {
              receiptData.subTotal += item!.totalAmount;
            }
          }
        }

        if (receiptData.taxes) {
          for (const tax of receiptData.taxes) {
            totalRecordTaxes += tax.amount;
          }
          // convert cents into dollars
          totalRecordTaxes = totalRecordTaxes / 100;
        }

        //if both tax items exist.. take the higher one (assumption)
        receiptData.totalTaxAmount =
          totalItemTaxes >= totalRecordTaxes ? totalItemTaxes : totalRecordTaxes;

        // sometimes taxes included into product price
        // in this case we have to subtract taxAmount from price and recalculate item's totalAmount to get
        // correct subTotal as receiptData.totalAmount should always be correct (i.e how much money
        // were actually charged) but in case we somehow got 0 totalAmount, we do our best and try to guess it
        const subAndTax = receiptData.subTotal + receiptData.totalTaxAmount;
        if (receiptData.totalAmount === 0) {
          receiptData.totalAmount = subAndTax;
        } else if (receiptData.totalAmount !== subAndTax) {
          receiptData.subTotal = receiptData.totalAmount - receiptData.totalTaxAmount;
          receiptData.items = this.recountProductPrices(receiptData.items);
        }

        if (preprocessedEntity.hasForex) {
          receiptData.calculatedTotalBillingAmount =
            receiptData.totalAmount - receiptData!.subTotal;
        }

        const isTravelMerchant =
          receiptType === ReceiptTypes.AIRFARE ||
          receiptType === ReceiptTypes.VEHICLE_RENTAL ||
          receiptType === ReceiptTypes.FUEL;
        // determine if preprocessedEntity has hasValidDescriptions
        preprocessedEntity.hasDisallowedMerchant = hasDisallowedMerchant(
          merchantData,
          isTravelMerchant,
        );
        const isZoomMerchant =
          /zoom.us/i.test(merchantData.name) && merchantData.categoryCode === "4814";
        preprocessedEntity.hasValidDescriptions = isZoomMerchant
          ? hasGoodZoomDescriptions(receiptData.items)
          : hasGoodEnoughDescriptions(receiptData.items, receiptType);

        // flatten fuel data
        if (receiptType === ReceiptTypes.FUEL) {
          const fuelData = this.getFuelData(receiptData.items);
          preprocessedEntity.fuelData = fuelData;
        }

        // remove event and append to meta.events
        const { event: currentEvent } = preprocessedEntity;
        if (force && currentEvent) {
          currentEvent.force = true;
        }
        this.logger.verbose(ctx, "Event data", { event: currentEvent });
        const { meta } = preprocessedEntity;
        const { events } = meta ?? {};
        if (currentEvent && Array.isArray(events)) {
          meta?.events?.push(currentEvent);
        } else if (currentEvent) {
          preprocessedEntity.meta = { events: [currentEvent] };
        }
        delete preprocessedEntity.event;
      }
    } catch (err) {
      this.logger.error(ctx, "Error in preprocessor service:", {
        error: CIDError.exposeErrorProperties(err),
      });
    }

    const baseRule = RULES_MAP[receiptType] ?? RULES_MAP[ReceiptTypes.GENERAL];
    const rulesToUse = preprocessedEntity.hasForex
      ? [...baseRule, ...RULES_MAP[ReceiptTypes.FOREX]]
      : baseRule;
    this.logger.verbose(
      ctx,
      hasForex ? `Base rule of ${receiptType} contains forex` : `Base rule is ${receiptType}`,
      { entity },
    );
    return {
      entity: preprocessedEntity,
      rules: rulesToUse as Rule[],
      previousEntity: oldRecord ?? null,
      force,
    };
  }

  // for cases when taxes are included into product prices we need to recount raw price for each item
  // we can only do that if tax info for each product is provided in AC29 file
  private recountProductPrices(items: IItemSummary[]): IItemSummary[] {
    return items.map((item: IItemSummary) => {
      if (item.taxAmount) {
        item.price = item.price - item.taxAmount;
        item.totalAmount = item.price * item.quantity;
      }
      return item;
    });
  }

  // move level2data (ILevel2Data) to travelData (IDerivedExpenseData.ITravelData)
  private handleExpenseCorrelatorEvent({
    ctx,
    previousEntity,
    dataToProcess,
  }: {
    ctx: ContextDto;
    dataToProcess: ISmartReceiptsRecord;
    previousEntity: SmartReceiptsSchema | undefined | null;
  }): ISmartReceiptsRecord {
    const level2Data = "level2Data" in dataToProcess ? dataToProcess?.level2Data : undefined;

    const [hasL2Forex] = validatedAndGetLevel2Data(level2Data, "forex");
    if (hasL2Forex && previousEntity) {
      this.logger.error(ctx, "Not Happy Path. L2 forex data should be its first of its kind"); // unlikely to happen, but it might when we reprocess ACx due to outages
    }
    // Unlike Expense events, we do not project level2Data to travelData because we will do that when Expense event comes in
    return dataToProcess;
  }

  private normalizeExpenseEvent({
    ctx,
    previousEntity,
    dataToProcess,
    basicInfo,
  }: {
    basicInfo: BasicInfo;
    ctx: ContextDto;
    dataToProcess: SmartReceiptsExpenseEnrichment;
    previousEntity: SmartReceiptsSchema | undefined | null;
  }): ISmartReceiptsRecord {
    const { hasForex } = basicInfo;
    this.logger.verbose(ctx, "Handling expense event", { data: dataToProcess });
    const { data: expenseData } = dataToProcess;
    const formedSmartReceiptData = this.createSmartReceiptsRecordFromExpense(
      ctx,
      previousEntity,
      dataToProcess,
    );
    if (hasForex) {
      const smartReceiptForex = this.handleForexDataFromExpense({
        ctx,
        formedSmartReceiptData,
        previousEntity,
        expenseData,
      });
      return smartReceiptForex;
    }

    return formedSmartReceiptData;
  }

  public getFuelData(items: IItemSummary[]): FuelSummary[] | undefined {
    const fuelData = items.map((item) => ({
      amount: item.totalAmount,
      quantity: item.quantity,
      type: item.description,
      unitOfMeasure: item.unitOfMeasure || "GAL",
      unitPrice: item.price,
    }));

    return fuelData;
  }

  public async getOldData(ctx: ContextDto, expenseID: string, orgID: string) {
    try {
      const data = await this.dynamo.get(ctx, expenseID, orgID!);
      return Array.isArray(data?.Items) ? data?.Items[0] : null;
    } catch (err) {
      this.logger.error(ctx, "Error getting entity from database:", {
        error: CIDError.exposeErrorProperties(err),
      });
    }
  }

  /* Validates but do not throw error; it will fail in decision engine anyways */
  private handleForexDataFromExpense({
    ctx,
    formedSmartReceiptData,
    previousEntity,
    expenseData,
  }: {
    ctx: ContextDto;
    expenseData: IExpense;
    formedSmartReceiptData: ISmartReceiptsRecord;
    previousEntity: SmartReceiptsSchema | undefined | null;
  }): ISmartReceiptsRecord {
    const currentForex = expenseData.fields?.forex;
    const {
      billingCurrency: currBillingCurrency,
      originatingCurrency: currOriginatingCurrency,
      exchangeRate,
    } = currentForex ?? {};
    if (!currOriginatingCurrency && !currBillingCurrency) {
      throw new Error("Missing forex data.");
    }
    // Forex validation
    if (!previousEntity) {
      this.logger.warn(ctx, "Forex data expects to have a previous entity.");
    } else if ("receiptData" in previousEntity) {
      const oldForex = previousEntity?.level2Data?.forex;

      if (!Array.isArray(oldForex)) {
        this.logger.error(ctx, "Previous entity is expected to have a level2data.");
      } else if (oldForex?.[0]) {
        const {
          billingCurrencyCode: oldBillingCurrency,
          foreignCurrencyCode: oldOriginatingCurrency,
        } = oldForex[0] ?? {};
        if (
          currBillingCurrency?.name !== oldBillingCurrency ||
          currOriginatingCurrency?.name !== oldOriginatingCurrency
        ) {
          this.logger.error(ctx, "Forex data mismatch");
          throw new Error("Forex data mismatch");
        }
      }
    }
    // append forex data to old data
    const data = structuredClone(previousEntity ?? formedSmartReceiptData);
    if (
      data.receiptData &&
      expenseData.fields?.forex &&
      currOriginatingCurrency &&
      currBillingCurrency
    ) {
      data.receiptData.forex = {
        originatingCurrency: { ...currOriginatingCurrency },
        billingCurrency: { ...currBillingCurrency },
        exchangeRate,
      };
      const { crossBorderFee } = currBillingCurrency;
      if (crossBorderFee) {
        data.receiptData.fees = [
          { amount: convertToDollars(crossBorderFee), description: "Transaction Fee" },
        ];
      }
    }
    const oldDataHasValidReceiptItemDescriptions = previousEntity?.receiptData?.items
      ? hasGoodEnoughDescriptions(
          previousEntity?.receiptData?.items,
          formedSmartReceiptData.receiptType ?? ReceiptTypes.GENERAL,
        )
      : false;
    // respect old data's descriptions if they are good
    if (
      oldDataHasValidReceiptItemDescriptions &&
      previousEntity?.receiptData?.items &&
      data.receiptData
    ) {
      data.receiptData = { ...data.receiptData, items: previousEntity?.receiptData?.items };
    }
    const oldDataHasValidProductDescriptions = previousEntity?.product
      ? hasGoodEnoughDescriptions(
          previousEntity?.product,
          formedSmartReceiptData.receiptType ?? ReceiptTypes.GENERAL,
        )
      : false;

    if (oldDataHasValidProductDescriptions && previousEntity?.product) {
      data.product = previousEntity?.product;
    }

    return data;
  }

  /**Assumes no DB entry exists; happens on TMC match  */
  public createSmartReceiptsRecordFromExpense(
    ctx: ContextDto,
    previousEntity: SmartReceiptsSchema | undefined | null,
    dataToProcess: SmartReceiptsExpenseEnrichment,
  ): ISmartReceiptsRecord {
    const { data: expense, event } = dataToProcess;
    const placeholder = placeholderValueTxt; // required by ISmartReceiptsRecord but expenses does not have this data
    const { forex, travel } = expense.fields ?? {};
    const receiptItems = previousEntity?.receiptData?.items;
    const receiptItemsProducts = receiptItems ?? [
      {
        description: placeholder,
        grossAmount: convertToDollars(expense.amount),

        price: convertToDollars(expense.amount),
        quantity: 1,
        total: convertToDollars(expense.amount),
        totalAmount: convertToDollars(expense.amount),
        goodsOrServices: "Goods" as "Goods" | "Services",
      },
    ];
    const productItems = [
      {
        description: placeholder,
        price: convertToDollars(expense.amount),
        total: convertToDollars(expense.amount),
        goodsOrServices: "Goods" as "Goods" | "Services",
      },
    ];

    const data: ISmartReceiptsRecord = {
      approvalCode: 0,
      level2Data: {},
      expenseID: expense.ID,
      hasForex: !!forex?.billingCurrency?.name,
      isTravelRelated: !!travel?.isTravelRelated,
      cardToken: expense?.card?.referenceID ?? placeholder,
      controlNumber: 0,
      idMatchNumber: expense?.transactionID ?? placeholder,
      internalTransactionNumber: placeholder,
      last4: expense.card?.last4 ?? placeholder,
      postedDateTime: expense.postedDateTime ?? placeholder,
      product: productItems,
      transactionDateTime: expense.dateTime,
      type: "Credit" as "Credit" | "Debit", // omg,
      amountDue: convertToDollars(expense.amount),
      env: process.env.TSID_ENVIRONMENT ?? "dev",
      firstName: expense.userFirstName,
      lastName: expense.userLastName,
      location: expense?.merchantData?.location,
      merchantData: { ...expense.merchantData, ...expense.merchant },
      merchant: expense.merchant.name, // generateMerchantSection uses this
      orgID: expense.orgID,
      userID: expense.userID,
      receiptData: {
        items: receiptItemsProducts,
        subTotal: convertToDollars(expense.amount),
        totalAmount: convertToDollars(expense.amount),
        totalTaxAmount: 0,
      },
      event,
    };

    const receiptType = expense?.merchant?.categoryCode
      ? getReceiptTypeByMerchantCategoryCode(expense?.merchant?.categoryCode)
      : ReceiptTypes.GENERAL;
    const travelFields = expense?.fields?.travel;
    const { booking } = travelFields ?? {};
    const bookingID = booking?.ID ?? placeholder;
    const hasLevel2Data = !!booking?.transaction?.hasLevel2;
    const hasTMCData = !!booking?.tmc?.hasTMC;
    const { airfare, vehicleRental } = booking ?? {};

    if (receiptType === ReceiptTypes.AIRFARE) {
      data.travelData = {
        bookingID,
        hasLevel2Data,
        hasTMCData,
        airfare: airfare ? airfare[0] : null,
      };
    }

    if (receiptType === ReceiptTypes.VEHICLE_RENTAL) {
      data.travelData = {
        bookingID,
        hasLevel2Data,
        hasTMCData,
        vehicleRental: vehicleRental ? vehicleRental[0] : null,
      };
    }

    this.logger.verbose(ctx, "Created data from Expense event:", { data });

    return data;
  }

  projectCurrentTravelData(ctx: ContextDto, data: ISmartReceiptsRecord): ITravelData {
    const { receiptType, travelData, level2Data } = data ?? {};
    const { bookingID, hasLevel2Data, hasTMCData } = travelData ?? {};
    const hasAirfare = "airfare" in level2Data || "airfare" in level2Data;
    const hasVehicleRental = "rental" in level2Data;
    const newData: ITravelData = {
      bookingID: bookingID ?? placeholderValueTxt,
      hasLevel2Data: !!(hasLevel2Data || hasAirfare || hasVehicleRental),
      hasTMCData: !!hasTMCData,
    };
    this.logger.verbose(ctx, "Projecting event's current travel data:", { data });

    if (
      level2Data.airfare &&
      receiptType === ReceiptTypes.AIRFARE &&
      hasLevel2Data &&
      newData.airfare
    ) {
      newData.airfare = {
        ...level2Data?.airfare[0],
      };
    }
    if (
      level2Data.airfare &&
      receiptType === ReceiptTypes.VEHICLE_RENTAL &&
      hasLevel2Data &&
      newData.airfare
    ) {
      newData.airfare = {
        ...level2Data?.airfare[0],
      };
    }
    const shouldReplace = !hasTMCData;
    // this.logger.verbose(ctx, `Should replace travel data: ${shouldReplace}`, { data: newData });
    return shouldReplace ? newData : travelData!;
  }

  private projectCurrentTravelDataToUseIfOldDataExists(
    ctx: ContextDto,
    oldData: SmartReceiptsSchema | null | undefined,
    newData: ISmartReceiptsRecord,
  ): ITravelData {
    const { receiptType: oldReceiptType, travelData: oldTravelData } = oldData ?? {};
    const {
      bookingID: oldBookingID,
      hasLevel2Data: oldHasLevel2Data,
      hasTMCData: oldHasTMCData,
    } = oldTravelData ?? {};
    const { receiptType: newReceiptType, travelData: newTravelData } = newData ?? {};
    const {
      bookingID: newBookingID,
      hasLevel2Data: newHasLevel2Data,
      hasTMCData: newHasTMCData,
    } = newTravelData ?? {};
    const isBookingIDDifferent = oldBookingID !== newBookingID;

    if (oldReceiptType !== newReceiptType && isBookingIDDifferent) {
      // this is a rare case where the booking ID is different but the receipt type is different
      this.logger.verbose(ctx, "Receipt type mismatch:", {
        data: { oldData, newData, c1: newReceiptType, c2: oldReceiptType },
      });
    }

    const oldHasRelevantData = oldHasLevel2Data || oldHasTMCData;
    const newHasRelevantData = newHasLevel2Data || newHasTMCData;

    const valuesToConsider = { oldHasLevel2Data, oldHasTMCData, newHasLevel2Data, newHasTMCData };
    this.logger.verbose(ctx, `Evaluating: ${JSON.stringify(valuesToConsider)}`);
    const REPLACE_OLD = "replaceOld";
    const DO_NOTHING = "doNothing";
    let action = REPLACE_OLD; // default action
    let scenario = "";

    if (!oldHasRelevantData && newHasRelevantData) {
      // overwrite old data with new data
      action = REPLACE_OLD;
    } else if (oldHasRelevantData && !newHasRelevantData) {
      action = DO_NOTHING;
    } else if (oldHasRelevantData && newHasRelevantData) {
      this.logger.verbose(ctx, "Both data are of interest to us. Checking for relevance");
      if (newHasTMCData && !oldHasTMCData) {
        scenario = "Old data is more relevant than new. TMC data came in before level 2 data";
        action = DO_NOTHING;
      } else {
        scenario = "New data has more relevant than old";
        action = REPLACE_OLD;
      }
    }

    this.logger.verbose(ctx, `Scenario: ${scenario}:`, { data: { oldData, newData } });

    const shouldReplace = action === REPLACE_OLD;
    const dataToUse = shouldReplace ? newData : oldData;
    const travelData: ITravelData = {
      bookingID: shouldReplace ? newBookingID! : oldBookingID!,
      hasLevel2Data: shouldReplace ? newHasLevel2Data : oldHasLevel2Data,
      hasTMCData: shouldReplace ? newHasTMCData : oldHasTMCData,
    };

    try {
      this.logger.verbose(ctx, `Executing projection action: ${action}`);

      if (dataToUse?.receiptType === ReceiptTypes.AIRFARE && newTravelData?.airfare) {
        travelData.airfare = newTravelData.airfare;
      } else if (
        dataToUse?.receiptType === ReceiptTypes.VEHICLE_RENTAL &&
        newTravelData?.vehicleRental
      ) {
        travelData.vehicleRental = newTravelData.vehicleRental;
      }
    } catch (err) {
      this.logger.error(ctx, "Error in projection:", {
        error: CIDError.exposeErrorProperties(err),
      });
    }
    return travelData;
  }
}
