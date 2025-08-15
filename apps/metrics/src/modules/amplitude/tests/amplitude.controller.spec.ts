import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, LambdaService } from "@core/nestjs-shared";

import { AmplitudeService } from "../../amplitude/amplitude.service";
import { AmplitudeController } from "../amplitude.controller";

vi.mock("@aws-sdk/client-lambda");

describe("AmplitudeController", () => {
  let amplitudeController: AmplitudeController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AmplitudeController],
      providers: [
        AmplitudeService,
        {
          provide: AppLogger,
          useValue: {
            serviceName: "metrics",
          },
        },
        {
          provide: AmplitudeService,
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

    amplitudeController = moduleRef.get<AmplitudeController>(AmplitudeController);
  });

  it("should be defined", () => {
    expect(amplitudeController).toBeDefined();
  });
});
