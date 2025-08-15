import { ConfigService } from "@nestjs/config";
import { Test, TestingModule } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BookingType } from "@core/center-sdk";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import { TinybirdService } from "../../tinybird/tinybird.service";
import { InsightsService } from "../insights.service";

vi.mock("@aws-sdk/client-lambda");

describe("InsightsService", () => {
  let service: InsightsService;
  let tinybirdService: TinybirdService;
  let lambdaService: LambdaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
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
            get: () => "http://localhost:3000/pipe",
          },
        },
        {
          provide: LambdaService,
          useValue: {
            invokeLambda: () =>
              Promise.resolve({
                body: [],
              }),
          },
        },
      ],
    }).compile();

    tinybirdService = module.get<TinybirdService>(TinybirdService);
    service = module.get<InsightsService>(InsightsService);
    lambdaService = module.get<LambdaService>(LambdaService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should calculate total spent by bookingType", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;
    const queryParams = {};

    const queryResult = {
      data: [
        { bookingType: BookingType.airfare, total: 100 },
        { bookingType: BookingType.vehicleRental, total: 200 },
        { bookingType: BookingType.hotel, total: 300 },
      ],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);
    vi.spyOn(lambdaService, "invokeLambda").mockResolvedValue({ body: [] });

    const result = await service["getTotalSpentByCategory"](ctx, queryParams);

    expect(result).toEqual({
      totalSpent: { total: 600 },
      airfareSpent: { total: 100 },
      carSpent: { total: 200 },
      hotelSpent: { total: 300 },
    });
  });

  it("should calculate number of travelers", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [{ totalTravelers: 74 }],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getNumberOfTravelers"](ctx, queryParams);

    expect(result).toEqual({
      totalTravelers: { total: 74 },
    });
  });

  it("should calculate spent by platform", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [
        { label: "Off Platform", id: "Off Platform", value: 150 },
        { label: "On Platform", id: "On Platform", value: 200 },
      ],
    };

    const total = { label: "Total", id: "Total", value: 350 };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getSpentByPlatform"](ctx, queryParams);

    expect(result).toEqual([...queryResult.data, total]);
  });

  it("should calculate spent by vendor", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [
        {
          bookingPlatform: "offPlatform",
          total: 150,
          merchantName: "John Doe",
          bookingType: BookingType.airfare,
          merchantLogo: "123",
        },
        {
          bookingPlatform: "onPlatform",
          total: 50,
          merchantName: "John Doe",
          bookingType: BookingType.airfare,
          merchantLogo: "123",
        },
        {
          bookingPlatform: "onPlatform",
          total: 200,
          merchantName: "Jane Doe",
          bookingType: BookingType.hotel,
          merchantLogo: null,
        },
      ],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getSpentByVendor"](ctx, queryParams);

    expect(result).toEqual({
      ["John Doe"]: {
        total: 200,
        onPlatform: 50,
        offPlatform: 150,
        logo: "123",
        bookingType: BookingType.airfare,
      },
      ["Jane Doe"]: {
        total: 200,
        onPlatform: 200,
        offPlatform: 0,
        logo: null,
        bookingType: BookingType.hotel,
      },
    });
  });

  it("should calculate spent by traveler", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [
        { bookingPlatform: "offPlatform", total: 150, travelerID: "1" },
        { bookingPlatform: "onPlatform", total: 50, travelerID: "1" },
        { bookingPlatform: "onPlatform", total: 200, travelerID: "2" },
        { bookingPlatform: "onPlatform", total: 10, travelerID: null },
      ],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);
    vi.spyOn(lambdaService, "invokeLambda").mockResolvedValue({
      body: [
        {
          ID: "1",
          firstName: "John",
          lastName: "Doe",
          avatarBackgroundColor: "#000000",
        },
        {
          ID: "2",
          firstName: "Jane",
          lastName: "Doe",
          avatarBackgroundColor: "#FFFFFF",
        },
      ],
    });

    const result = await service["getSpentByTraveler"](ctx, queryParams);

    expect(result).toEqual({
      ["Jane Doe"]: {
        bgColor: "#FFFFFF",
        offPlatform: 0,
        onPlatform: 200,
        total: 200,
      },
      ["John Doe"]: {
        bgColor: "#000000",
        offPlatform: 150,
        onPlatform: 50,
        total: 200,
      },
      ["Unspecified Traveler"]: {
        bgColor: null,
        offPlatform: 0,
        onPlatform: 10,
        total: 10,
      },
    });
  });

  it("should calculate spent by month", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [
        { date: 202411, total: 150 },
        { date: 202410, total: 50 },
      ],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getTotalSpentByMonth"](ctx, queryParams);

    expect(result).toEqual([
      { date: "2024-11", total: 150 },
      { date: "2024-10", total: 50 },
    ]);
  });

  it("should calculate spent by Policy Compliance", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [
        { label: "Compliant", id: "Compliant", value: 150 },
        { label: "Not compliant", id: "Not compliant", value: 200 },
      ],
    };
    const total = { label: "Total", id: "Total", value: 350 };
    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getPolicyCompliance"](ctx, queryParams);

    expect(result).toEqual([...queryResult.data, total]);
  });

  it("should calculate spent by CO2 Emissions", async () => {
    const ctx: ContextDto = { user: { orgID: "12345" } } as ContextDto;

    const queryParams = {};

    const queryResult = {
      data: [{ co2Emissions: 100 }],
    };

    vi.spyOn(tinybirdService, "query").mockResolvedValue(queryResult);

    const result = await service["getCO2Emissions"](ctx, queryParams);

    expect(result).toEqual({ co2Emissions: { total: 100 } });
  });
});
