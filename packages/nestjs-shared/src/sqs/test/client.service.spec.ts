import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SQSClientService } from "../client.service";

describe("LoggerService", () => {
  let sqsClient: SQSClientService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: "SERVICE_NAME",
          useValue: "logger",
        },
        SQSClientService,
      ],
    }).compile();

    sqsClient = await moduleRef.resolve<SQSClientService>(SQSClientService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(sqsClient).toBeDefined();
  });
});
