import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger } from "@core/nestjs-shared";

import { DynamoDBService } from "../dynamodb/dynamodb.service";
import { SQSMessageHandlerService } from "../sqs-message-handler.service";

const mockSQSHandlerService = {
  handleMessage: vi.fn(),
};

const mockDynamoDBService = {
  get: vi.fn(),
};
describe("SQSHandlerService", () => {
  let sqsHandlerService: SQSMessageHandlerService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: SQSMessageHandlerService,
          useValue: mockSQSHandlerService,
        },
        {
          provide: AppLogger,
          useValue: {
            serviceName: "receiptsDataProcessor",
          },
        },
        {
          provide: DynamoDBService,
          useValue: mockDynamoDBService,
        },
      ],
    }).compile();

    sqsHandlerService = moduleRef.get<SQSMessageHandlerService>(SQSMessageHandlerService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(sqsHandlerService).toBeDefined();
  });
});
