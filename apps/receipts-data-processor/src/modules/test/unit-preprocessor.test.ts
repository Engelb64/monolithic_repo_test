import { Test, TestingModule } from "@nestjs/testing";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  ISmartReceiptsRecord,
  ReceiptTypes,
  SmartReceiptsExpenseEnrichment,
} from "@core/center-sdk";
import {
  chevronFuelItems,
  generalReceiptDataMock,
  multiFuelItemsValid,
  postProcessedBothTaxReceiptDataMock1,
  postProcessedBothTaxReceiptDataMock2,
  postProcessedForexRecord,
  postProcessedFuelReceiptDataMock,
  postProcessedHotelReceiptDataMock,
  postProcessedInvalidZoomReceiptDataMock,
  postProcessedMultiTaxItemReceiptDataMock,
  postProcessedNoTaxReceiptDataMock,
  postProcessedTaxIncluded1ReceiptDataMock,
  postProcessedTaxIncluded2ReceiptDataMock,
  postProcessedTaxItemReceiptDataMock,
  postProcessedTaxRecordReceiptDataMock,
  postProcessedVehicleMock,
  preProcessedAirfareExpenseSqSEvent,
  preProcessedBothTaxReceiptDataMock1,
  preProcessedBothTaxReceiptDataMock2,
  preProcessedForexExpenseSqSEvent,
  preProcessedFuelReceiptDataMock,
  preProcessedHotelReceiptDataMock,
  preProcessedInvalidZoomReceiptDataMock,
  preProcessedMultiTaxItemReceiptDataMock,
  preProcessedNoTaxReceiptDataMock,
  preProcessedTaxIncluded1ReceiptDataMock,
  preProcessedTaxIncluded2ReceiptDataMock,
  preProcessedTaxItemReceiptDataMock,
  preProcessedTaxRecordReceiptDataMock,
  preProcessedVehicleRentalExpenseSqSEvent,
  processedFuelData,
  processedMultiFuelData,
} from "@core/fake-data/src/ReceiptMocks";
import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { SmartReceiptsSchema } from "../dynamodb/dynamodb.repository";
import { DynamoDBService } from "../dynamodb/dynamodb.service";
import { PreprocessorService } from "../preprocessor/preprocessor.service";
import { RULES_MAP } from "../rules/rulesLists";

const LoggerMock = {
  serviceName: "receiptsDataProcessor",
  info: vi.fn(),
  verbose: vi.fn(),
  error: vi.fn(),
};
describe("PreprocessorService", () => {
  const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;
  let preprocessorService: PreprocessorService;
  let dynamodbService: DynamoDBService;
  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PreprocessorService,
        {
          provide: AppLogger,
          useValue: LoggerMock,
        },
        {
          provide: DynamoDBService,
          useValue: DynamoDBService,
        },
      ],
    }).compile();
    preprocessorService = module.get<PreprocessorService>(PreprocessorService);
    dynamodbService = module.get<DynamoDBService>(DynamoDBService);
  });
  it("should be defined", () => {
    expect(preprocessorService).toBeDefined();
    expect(dynamodbService).toBeDefined();
  });

  it(
    "getFuelData",
    () => {
      const result = preprocessorService["getFuelData"](chevronFuelItems);
      expect(result).toEqual(processedFuelData);
    },
    { skip: false },
  );
  it(
    "getMultiFuelData",
    () => {
      const result = preprocessorService["getFuelData"](multiFuelItemsValid);
      expect(result).toEqual(processedMultiFuelData);
    },
    { skip: false },
  );

  it(
    "preprocess raw fuel data",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);
      postProcessedFuelReceiptDataMock.meta = {
        events: [preProcessedFuelReceiptDataMock.event!],
      };
      delete postProcessedFuelReceiptDataMock.event;

      const res = await preprocessorService.run(ctx, preProcessedFuelReceiptDataMock);
      expect(res).toEqual({
        entity: postProcessedFuelReceiptDataMock,
        rules: RULES_MAP[ReceiptTypes.FUEL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it(
    "preprocess raw hotel data",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);
      postProcessedHotelReceiptDataMock.meta = {
        events: [preProcessedHotelReceiptDataMock.event!],
      };
      delete postProcessedHotelReceiptDataMock.event;

      const res = await preprocessorService.run(ctx, preProcessedHotelReceiptDataMock);
      expect(res).toEqual({
        entity: postProcessedHotelReceiptDataMock,
        rules: RULES_MAP[ReceiptTypes.GENERAL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it(
    "preprocess data with disallowed merchant",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);

      const dataPreProsessedMock = {
        ...preProcessedHotelReceiptDataMock,
        merchantData: {
          ...preProcessedHotelReceiptDataMock.merchantData,
          name: "Starbucks",
          categoryCode: "5814",
        },
      } as ISmartReceiptsRecord;

      postProcessedHotelReceiptDataMock.meta = {
        events: [dataPreProsessedMock.event!],
      };
      delete postProcessedHotelReceiptDataMock.event;

      const dataPostProcessedMock = {
        ...postProcessedHotelReceiptDataMock,
        merchantData: {
          ...postProcessedHotelReceiptDataMock.merchantData,
          name: "Starbucks",
          categoryCode: "5814",
        },
        hasDisallowedMerchant: true,
      } as ISmartReceiptsRecord;

      const res = await preprocessorService.run(ctx, dataPreProsessedMock);
      expect(res).toEqual({
        entity: dataPostProcessedMock,
        rules: RULES_MAP[ReceiptTypes.GENERAL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it(
    "preprocess zoom expense with invalid description",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);

      postProcessedInvalidZoomReceiptDataMock.meta = {
        events: [preProcessedInvalidZoomReceiptDataMock.event!],
      };
      delete postProcessedInvalidZoomReceiptDataMock.event;

      const res = await preprocessorService.run(ctx, preProcessedInvalidZoomReceiptDataMock);
      expect(res).toEqual({
        entity: postProcessedInvalidZoomReceiptDataMock,
        rules: RULES_MAP[ReceiptTypes.GENERAL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it(
    "preprocess zoom expense with invalid description",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);

      const dataPreProsessedMock = {
        ...preProcessedInvalidZoomReceiptDataMock,
        product: [
          {
            description: "ROOM CONNECTOR",
            goodsOrServices: "Goods",
            price: 711.6,
            quantity: 1,
            total: 711.6,
          },
          {
            description: "null",
            goodsOrServices: "Goods",
            price: 711.6,
            quantity: 1,
            total: 711.6,
          },
        ],
        receiptData: {
          items: [
            {
              description: "ROOM CONNECTOR",
              discountAmount: null,
              goodsOrServices: "Goods",
              grossAmount: 71.16,
              price: 711.6,
              quantity: 1,
              taxRate: 0,
              totalAmount: 711.6,
            },
            {
              description: "null",
              discountAmount: null,
              goodsOrServices: "Goods",
              grossAmount: 71.16,
              price: 711.6,
              quantity: 1,
              taxRate: 0,
              totalAmount: 711.6,
            },
          ],
          subTotal: 0,
          totalAmount: 0,
          totalTaxAmount: 0,
        },
      } as ISmartReceiptsRecord;

      postProcessedInvalidZoomReceiptDataMock.meta = {
        events: [dataPreProsessedMock.event!],
      };
      delete postProcessedInvalidZoomReceiptDataMock.event;

      const dataPostProcessedMock = {
        ...postProcessedInvalidZoomReceiptDataMock,
        product: [
          {
            description: "ROOM CONNECTOR",
            goodsOrServices: "Goods",
            price: 711.6,
            quantity: 1,
            total: 711.6,
          },
          {
            description: "null",
            goodsOrServices: "Goods",
            price: 711.6,
            quantity: 1,
            total: 711.6,
          },
        ],
        receiptData: {
          items: [
            {
              description: "ROOM CONNECTOR",
              discountAmount: null,
              goodsOrServices: "Goods",
              grossAmount: 71.16,
              price: 711.6,
              quantity: 1,
              taxRate: 0,
              totalAmount: 711.6,
            },
            {
              description: "null",
              discountAmount: null,
              goodsOrServices: "Goods",
              grossAmount: 71.16,
              price: 711.6,
              quantity: 1,
              taxRate: 0,
              totalAmount: 711.6,
            },
          ],
          subTotal: 1423.2,
          totalAmount: 1423.2,
          totalTaxAmount: 0,
        },

        hasValidDescriptions: true,
      } as ISmartReceiptsRecord;

      const res = await preprocessorService.run(ctx, dataPreProsessedMock);
      expect(res).toEqual({
        entity: dataPostProcessedMock,
        rules: RULES_MAP[ReceiptTypes.GENERAL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it(
    "preprocess spotnana trip fee data",
    async () => {
      vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);

      const spotnanaFeeDataPreProsessedMock = {
        ...preProcessedHotelReceiptDataMock,
        merchantData: {
          ...preProcessedHotelReceiptDataMock.merchantData,
          name: "Spotnana Trip Fee",
          categoryCode: "4722",
        },
      } as ISmartReceiptsRecord;

      postProcessedHotelReceiptDataMock.meta = {
        events: [spotnanaFeeDataPreProsessedMock.event!],
      };
      delete postProcessedHotelReceiptDataMock.event;

      const spotnanaFeeDataPostProcessedMock = {
        ...postProcessedHotelReceiptDataMock,
        merchantData: {
          ...postProcessedHotelReceiptDataMock.merchantData,
          name: "Spotnana Trip Fee",
          categoryCode: "4722",
        },
        hasDisallowedMerchant: false,
      } as ISmartReceiptsRecord;

      const res = await preprocessorService.run(ctx, spotnanaFeeDataPreProsessedMock);
      expect(res).toEqual({
        entity: spotnanaFeeDataPostProcessedMock,
        rules: RULES_MAP[ReceiptTypes.GENERAL],
        previousEntity: null,
        force: false,
      });
    },
    { skip: false },
  );

  it("should calculate total and subtotal based on taxes in items", async () => {
    const res = await preprocessorService.run(ctx, preProcessedTaxItemReceiptDataMock);
    postProcessedTaxItemReceiptDataMock.meta = {
      events: [preProcessedTaxItemReceiptDataMock.event!],
    };
    delete postProcessedTaxItemReceiptDataMock.event;

    expect(res).toEqual({
      entity: postProcessedTaxItemReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should calculate subtotal based on 9006 tax record", async () => {
    const res = await preprocessorService.run(ctx, preProcessedTaxRecordReceiptDataMock);
    postProcessedTaxRecordReceiptDataMock.meta = {
      events: [preProcessedTaxRecordReceiptDataMock.event!],
    };
    delete postProcessedTaxRecordReceiptDataMock.event;
    expect(res).toEqual({
      entity: postProcessedTaxRecordReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("subtotal should equal total if there is no tax in items or record", async () => {
    const res = await preprocessorService.run(ctx, preProcessedNoTaxReceiptDataMock);
    postProcessedNoTaxReceiptDataMock.meta = {
      events: [preProcessedNoTaxReceiptDataMock.event!],
    };
    delete postProcessedNoTaxReceiptDataMock.event;

    expect(res).toEqual({
      entity: postProcessedNoTaxReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should calculate taxes if both item taxes and records exist, but take the higher tax amount (item)", async () => {
    const res = await preprocessorService.run(ctx, preProcessedBothTaxReceiptDataMock1);
    postProcessedBothTaxReceiptDataMock1.meta = {
      events: [preProcessedBothTaxReceiptDataMock1.event!],
    };
    delete postProcessedBothTaxReceiptDataMock1.event;
    expect(res).toEqual({
      entity: postProcessedBothTaxReceiptDataMock1,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should calculate taxes if both item taxes and records exist, but take the higher tax amount (record)", async () => {
    const res = await preprocessorService.run(ctx, preProcessedBothTaxReceiptDataMock2);
    postProcessedBothTaxReceiptDataMock2.meta = {
      events: [preProcessedBothTaxReceiptDataMock2.event!],
    };
    delete postProcessedBothTaxReceiptDataMock2.event;
    expect(res).toEqual({
      entity: postProcessedBothTaxReceiptDataMock2,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should recount subtotal if taxes are included in product price", async () => {
    const res = await preprocessorService.run(ctx, preProcessedTaxIncluded1ReceiptDataMock);
    postProcessedTaxIncluded1ReceiptDataMock.meta = {
      events: [preProcessedTaxIncluded1ReceiptDataMock.event!],
    };
    delete postProcessedTaxIncluded1ReceiptDataMock.event;
    expect(res).toEqual({
      entity: postProcessedTaxIncluded1ReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should recount line items if taxes are included in product price", async () => {
    const res = await preprocessorService.run(ctx, preProcessedTaxIncluded2ReceiptDataMock);
    postProcessedTaxIncluded2ReceiptDataMock.meta = {
      events: [preProcessedTaxIncluded2ReceiptDataMock.event!],
    };
    delete postProcessedTaxIncluded2ReceiptDataMock.event;
    expect(res).toEqual({
      entity: postProcessedTaxIncluded2ReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should calculate taxes when there are multiple tax items", async () => {
    const res = await preprocessorService.run(ctx, preProcessedMultiTaxItemReceiptDataMock);
    postProcessedMultiTaxItemReceiptDataMock.meta = {
      events: [preProcessedMultiTaxItemReceiptDataMock.event!],
    };
    delete postProcessedMultiTaxItemReceiptDataMock.event;

    expect(res).toEqual({
      entity: postProcessedMultiTaxItemReceiptDataMock,
      rules: RULES_MAP[ReceiptTypes.GENERAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should reproject airfare travel data", async () => {
    vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);
    const res = await preprocessorService.run(
      ctx,
      preProcessedAirfareExpenseSqSEvent as SmartReceiptsExpenseEnrichment,
    );

    const airfareExpenseSummary = preprocessorService.createSmartReceiptsRecordFromExpense(
      ctx,
      null,
      preProcessedAirfareExpenseSqSEvent,
    );
    const postProcessedAirfareExpenseSqSEvent = {
      ...airfareExpenseSummary,
      hasValidDescriptions: false,
      hasDisallowedMerchant: false,
      receiptType: ReceiptTypes.AIRFARE,
      meta: { events: [airfareExpenseSummary.event] },
    };
    delete postProcessedAirfareExpenseSqSEvent.event;
    expect(res).toEqual({
      entity: postProcessedAirfareExpenseSqSEvent,
      rules: RULES_MAP[ReceiptTypes.AIRFARE],
      previousEntity: null,
      force: false,
    });
  });

  it("should reproject vehicleRental travel data", async () => {
    vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);
    const res = await preprocessorService.run(
      ctx,
      preProcessedVehicleRentalExpenseSqSEvent as SmartReceiptsExpenseEnrichment,
    );

    const vehicleRentalExpenseSummary = preprocessorService.createSmartReceiptsRecordFromExpense(
      ctx,
      null,
      preProcessedVehicleRentalExpenseSqSEvent,
    );
    const postProcessedVehicleRentalExpenseSqSEvent = {
      ...vehicleRentalExpenseSummary,
      hasValidDescriptions: false,
      hasDisallowedMerchant: false,
      receiptType: ReceiptTypes.VEHICLE_RENTAL,
      meta: { events: [vehicleRentalExpenseSummary.event] },
    };
    delete postProcessedVehicleRentalExpenseSqSEvent.event;
    expect(res).toEqual({
      entity: postProcessedVehicleRentalExpenseSqSEvent,
      rules: RULES_MAP[ReceiptTypes.VEHICLE_RENTAL],
      previousEntity: null,
      force: false,
    });
  });

  it("should process l2 forex data", async () => {
    vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(null);
    const prevExpenseCorrelatorMsg = preprocessorService.createSmartReceiptsRecordFromExpense(
      ctx,
      null,
      preProcessedForexExpenseSqSEvent,
    );
    const prevForexSummary: SmartReceiptsSchema = {
      PK: "",
      SK: "",
      ...prevExpenseCorrelatorMsg,
      product: [
        {
          description: "Good description yo",
          price: 7471.02,
          total: 7471.02,
          goodsOrServices: "Goods",
        },
      ],
      receiptData: {
        ...prevExpenseCorrelatorMsg.receiptData,
        items: [
          {
            description: "Good description yo",
            grossAmount: 0,
            goodsOrServices: "Goods",
            price: 0,
            quantity: 1,
            totalAmount: 0,
          },
        ],
        calculatedTotalBillingAmount: 0,
        subTotal: 7471.02,
        totalAmount: 7471.02,
      },
    };
    const { receiptType } = preprocessorService.unwrapMessage(ctx, prevForexSummary);
    expect(receiptType).toEqual(ReceiptTypes.GENERAL);
    const oldData = structuredClone(prevForexSummary);
    delete oldData.event;
    vi.spyOn(preprocessorService, "getOldData").mockResolvedValue(oldData);
    const res = await preprocessorService.run(
      ctx,
      preProcessedForexExpenseSqSEvent as SmartReceiptsExpenseEnrichment,
    );

    const forexExpenseSummary = preprocessorService.createSmartReceiptsRecordFromExpense(
      ctx,
      prevForexSummary,
      preProcessedForexExpenseSqSEvent,
    );
    const postProcessedForexExpenseSqSEvent = {
      ...forexExpenseSummary,
      hasDisallowedMerchant: false,
      hasValidDescriptions: true,
      receiptType: ReceiptTypes.GENERAL,
      hasForex: true,
    };
    delete postProcessedForexExpenseSqSEvent.event;
    delete prevForexSummary.event;
    expect(res).toEqual({
      entity: { PK: "", SK: "", ...postProcessedForexRecord },
      rules: [...RULES_MAP[ReceiptTypes.GENERAL], ...RULES_MAP[ReceiptTypes.FOREX]],
      previousEntity: prevForexSummary,
      force: false,
    });
  });

  it("should be able to identify travel data with forex data", () => {
    const { receiptType: rt1, hasForex: hf1 } = preprocessorService.unwrapMessage(
      ctx,
      postProcessedVehicleMock,
    );
    expect(rt1).toEqual(ReceiptTypes.VEHICLE_RENTAL);
    expect(hf1).toEqual(false);
    const withForex = {
      ...postProcessedVehicleMock,
      level2Data: {
        ...postProcessedVehicleMock.level2Data.rental,
        forex: [
          {
            foreignCurrencyCode: "USD",
            billingCurrencyCode: "USD", // hard-code USD for now
            crossBorderFee: 1,
            exchangeRate: 1,
            foreignAmount: 2,
            postedAmount: 3,
          },
        ],
      },
    };
    const { receiptType: rt2, hasForex: hf2 } = preprocessorService.unwrapMessage(ctx, withForex);
    expect(rt2).toEqual(ReceiptTypes.VEHICLE_RENTAL);
    expect(hf2).toEqual(true);
  });

  it("should be able to identify general type data with forex data", () => {
    const { receiptType: rt1, hasForex: hf1 } = preprocessorService.unwrapMessage(
      ctx,
      generalReceiptDataMock,
    );
    expect(rt1).toEqual(ReceiptTypes.GENERAL);
    expect(hf1).toEqual(false);
    const withForex = {
      ...generalReceiptDataMock,
      level2Data: {
        forex: [
          {
            foreignCurrencyCode: "USD",
            billingCurrencyCode: "USD", // hard-code USD for now
            crossBorderFee: 1,
            exchangeRate: 1,
            foreignAmount: 2,
            postedAmount: 3,
          },
        ],
      },
    };
    const { receiptType: rt2, hasForex: hf2 } = preprocessorService.unwrapMessage(ctx, withForex);
    expect(rt2).toEqual(ReceiptTypes.GENERAL);
    expect(hf2).toEqual(true);
  });
});
