import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger } from "@core/nestjs-shared";

import { TinybirdService } from "../tinybird.service";

const mockHttpService = {
  post: vi.fn().mockResolvedValue({ data: 123 }),
};

describe("TinybirdService", () => {
  let tinybirdService: TinybirdService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
        {
          provide: AppLogger,
          useValue: {
            serviceName: "analytics",
          },
        },
        TinybirdService,
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
      ],
    }).compile();

    tinybirdService = moduleRef.get<TinybirdService>(TinybirdService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(tinybirdService).toBeDefined();
  });
});
