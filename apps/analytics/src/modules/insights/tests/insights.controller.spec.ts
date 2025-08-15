import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, LambdaService } from "@core/nestjs-shared";

import { TinybirdService } from "../../tinybird/tinybird.service";
import { InsightsController } from "../insights.controller";
import { InsightsService } from "../insights.service";

vi.mock("@aws-sdk/client-lambda");

describe("InsightsController", () => {
  let insightsController: InsightsController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [InsightsController],
      providers: [
        InsightsService,
        {
          provide: AppLogger,
          useValue: {
            serviceName: "analytics",
          },
        },
        {
          provide: TinybirdService,
          useValue: {
            query: vi.fn(),
            pipeName: "mock-pipe-name",
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
        {
          provide: LambdaService,
          useValue: {
            invokeLambda: () => Promise.resolve([]),
          },
        },
      ],
    }).compile();

    insightsController = moduleRef.get<InsightsController>(InsightsController);
  });

  it("should be defined", () => {
    expect(insightsController).toBeDefined();
  });
});
