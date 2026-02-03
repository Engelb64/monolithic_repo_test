import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger } from "../logger.service";

describe("LoggerService", () => {
  let loggerService: AppLogger;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: "SERVICE_NAME",
          useValue: "logger",
        },
        AppLogger,
      ],
    }).compile();

    loggerService = await moduleRef.resolve<AppLogger>(AppLogger);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(loggerService).toBeDefined();
  });
});
