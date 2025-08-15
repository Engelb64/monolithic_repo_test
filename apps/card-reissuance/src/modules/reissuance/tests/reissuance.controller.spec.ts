import { HttpException, HttpStatus } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { RenewalStatus } from "../dto/reissuance.dto";
import { ReissuanceController } from "../reissuance.controller";
import { ReissuanceRepository } from "../reissuance.repository";
import { ReissuanceService } from "../reissuance.service";

vi.mock("@aws-sdk/client-lambda");

export const getMockReissuanceItem = ({
  orgID,
  programID,
  createdAt = "2024-09-23T21:36:42.685Z",
  expirationDate = "31-12-31",
  expirationYYMM = "3112",
  entityType = "CARD-REISSUANCE",
  isActive = true,
  modifiedAt = "2024-09-23T21:36:42.685Z",
  renewalStatus = RenewalStatus.none,
}: {
  orgID: string;
  programID: string;
  createdAt?: string;
  entityType?: string;
  expirationDate?: string;
  expirationYYMM?: string;
  isActive?: boolean;
  modifiedAt?: string;
  renewalStatus?: RenewalStatus;
}) => ({
  PK: `ORGID#${orgID}`,
  SK: `PROGRAMID#${programID}`,
  createdAt,
  entityType,
  expirationDate,
  expirationYYMM,
  "GSI1-PK": `EXPIRATION#${expirationYYMM}`,
  "GSI1-SK": `ORGID#${orgID}#PROGRAMID#${programID}`,
  isActive,
  modifiedAt,
  orgID,
  programID,
  renewalStatus,
});

export const custIdListingRecordsMock = [
  {
    accountCode: "X-63A",
    customerId: "DGNFV",
    customerIdName: "Car Rental Company",
    customerIdStatus: "Active",
    customerIdCountry: "US",
    customerIdAddress1: "1234 MAIN ST",
    customerIdAddress2: null,
    customerIdCity: "Seattle",
    customerIdState: "WA",
    customerIdZip: "98101",
    customerIdCardType: "NZ",
    customerIdCardExpirationDate: "2807",
  },
];

const repositoryMock = {
  table: {
    query: vi.fn(),
  },
  entity: {
    put: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

describe("ReissuanceController", () => {
  let reissuanceController: ReissuanceController;

  const mockReissuanceService = {
    getEntitiesByOrg: vi.fn(),
    getEntitiesByDate: vi.fn(),
    prepareNewEntity: vi.fn(),
    addEntity: vi.fn(),
    updateEntity: vi.fn(),
    deleteEntity: vi.fn(),
    formatExpirationDate: vi.fn(),
    updateShippingPreference: vi.fn(),
  };

  const mockLogger = {
    verbose: vi.fn(),
    error: vi.fn(),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ReissuanceController],
      providers: [
        { provide: ReissuanceService, useValue: mockReissuanceService },
        { provide: AppLogger, useValue: mockLogger },
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
        {
          provide: ReissuanceRepository,
          useValue: repositoryMock,
        },
        {
          provide: "COMDATA_API",
          useFactory: () => {
            return (_ctx: ContextDto) => ({
              customerIdListing: () =>
                Promise.resolve({ records: { CustIdListingRecords: custIdListingRecordsMock } }),
            });
          },
        },
      ],
    }).compile();

    reissuanceController = moduleRef.get<ReissuanceController>(ReissuanceController);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(reissuanceController).toBeDefined();
  });

  describe("getEntity", () => {
    it("should call getEntitiesByOrg with correct params and return entity", async () => {
      const mockCtx = { user: { orgID: "123" } } as ContextDto;
      const programID = "456";
      const mockEntity = getMockReissuanceItem({ orgID: "123", programID: "456" });
      mockReissuanceService.getEntitiesByOrg.mockResolvedValue([mockEntity]);

      const result = await reissuanceController.getEntity(mockCtx, programID);

      expect(mockReissuanceService.getEntitiesByOrg).toHaveBeenCalledWith(mockCtx, programID);
      expect(result).toEqual([mockEntity]);
    });
  });

  describe("addEntity", () => {
    it("should create a new entity and return it", async () => {
      const mockCtx = { user: { orgID: "123" } } as ContextDto;
      const payload = { cardProgramID: "456", orgID: "123" };
      const mockEntity = getMockReissuanceItem({ orgID: "123", programID: "456" });

      mockReissuanceService.prepareNewEntity.mockResolvedValue(mockEntity);
      mockReissuanceService.addEntity.mockResolvedValue(undefined);
      mockReissuanceService.getEntitiesByOrg.mockResolvedValue([mockEntity]);

      const result = await reissuanceController.addEntity(mockCtx, payload);

      expect(mockReissuanceService.prepareNewEntity).toHaveBeenCalledWith(mockCtx, payload);
      expect(mockReissuanceService.addEntity).toHaveBeenCalledWith(mockCtx, mockEntity);
      expect(result).toEqual(mockEntity);
    });

    it("should throw HttpException on error", async () => {
      const mockCtx = { user: { orgID: "123" } } as ContextDto;
      const payload = { cardProgramID: "456", orgID: "123" };

      mockReissuanceService.prepareNewEntity.mockRejectedValue(new Error("Something went wrong"));

      await expect(reissuanceController.addEntity(mockCtx, payload)).rejects.toThrow(HttpException);
    });
  });

  describe("deleteEntity", () => {
    it("should delete a program and return OK status", async () => {
      const mockCtx = { user: { orgID: "123" } } as ContextDto;
      const params = { programID: "456" };

      mockReissuanceService.deleteEntity.mockResolvedValue(undefined);

      const result = await reissuanceController.deleteEntity(mockCtx, params);

      expect(mockReissuanceService.deleteEntity).toHaveBeenCalledWith(mockCtx, "456");
      expect(result).toBe(HttpStatus.OK);
    });
  });
});
