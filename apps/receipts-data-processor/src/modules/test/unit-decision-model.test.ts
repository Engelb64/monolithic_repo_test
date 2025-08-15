import { Test, TestingModule } from "@nestjs/testing";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { ReceiptTypes } from "@core/center-sdk";
import {
  generalReceiptDataMock,
  postProcessedForexRecord,
  postProcessedFuelReceiptDataMock,
} from "@core/fake-data/src/ReceiptMocks";
import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { DecisionModelService } from "../decision-model.service";
import { DynamoDBService } from "../dynamodb/dynamodb.service";
import { Rule } from "../rules/consts";
import { RULES_MAP } from "../rules/rulesLists";

const LoggerMock = {
  serviceName: "receiptsDataProcessor",
  info: vi.fn(),
  verbose: vi.fn(),
  error: vi.fn(),
};
describe("decisionModelService", () => {
  const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;
  let decisionModelService: DecisionModelService;
  let dynamodbService: DynamoDBService;
  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DecisionModelService,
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
    decisionModelService = module.get<DecisionModelService>(DecisionModelService);
    dynamodbService = module.get<DynamoDBService>(DynamoDBService);
  });
  it("should be defined", () => {
    expect(decisionModelService).toBeDefined();
    expect(dynamodbService).toBeDefined();
  });
  it(
    "should run general data through decision engine",
    async () => {
      const res = await decisionModelService.run(
        ctx,
        postProcessedFuelReceiptDataMock,
        RULES_MAP[ReceiptTypes.FUEL] as Rule[],
      );
      expect(res).toEqual({
        canGenerateReceipt: true,
        entity: postProcessedFuelReceiptDataMock,
      });

      const res2 = await decisionModelService.run(
        ctx,
        generalReceiptDataMock,
        RULES_MAP[ReceiptTypes.GENERAL] as Rule[],
      );
      expect(res2.canGenerateReceipt).toEqual(true);
      expect(res2.entity.nonComplianceReasons).toEqual([]);
    },
    { skip: false },
  );
  it(
    "run fuel data through decision engine",
    async () => {
      const res = await decisionModelService.run(
        ctx,
        postProcessedFuelReceiptDataMock,
        RULES_MAP[ReceiptTypes.FUEL] as Rule[],
      );
      expect(res).toEqual({
        canGenerateReceipt: true,
        entity: postProcessedFuelReceiptDataMock,
      });
    },
    { skip: false },
  );
  it(
    "should run forex data",
    async () => {
      const forexRules = [...RULES_MAP[ReceiptTypes.GENERAL], ...RULES_MAP[ReceiptTypes.FOREX]];
      const res = await decisionModelService.run(ctx, postProcessedForexRecord, forexRules);
      expect(res.entity.nonComplianceReasons).toEqual([]);
      expect(res.canGenerateReceipt).toEqual(true);
      const { receiptData } = postProcessedForexRecord;
      if (receiptData) receiptData.fees = undefined;
      const res2 = await decisionModelService.run(ctx, postProcessedForexRecord, forexRules);
      expect(res2.entity.nonComplianceReasons).toEqual([
        {
          actions: [
            {
              operator: "decrease",
              property: "complianceConfidenceLevel",
              value: 100,
            },
          ],
          conditions: [
            {
              operator: "notexists",
              property: "receiptData.fees",
              value: true,
            },
          ],
          description: "receiptData.fees.amount does not exists",
          if: "all",
        },
      ]);
      expect(res2.canGenerateReceipt).toEqual(false);
    },
    { skip: false },
  );
});
