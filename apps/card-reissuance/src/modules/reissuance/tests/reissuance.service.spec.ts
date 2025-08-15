import { ConfigService } from "@nestjs/config";
import { Test, TestingModule } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import {
  AppLogger,
  CardsService,
  ContextDto,
  OrganizationsService,
  SQSClientService,
  UsersService,
} from "@core/nestjs-shared";

import { CentralAddressDto } from "../dto/central-address.dto";
import {
  ReissuanceDto,
  RenewalStatus,
  UpdatableReissuanceShippingPreference,
} from "../dto/reissuance.dto";
import { ShippingPreference } from "../dto/shipping-preference.dto";
import { ReissuanceRepository } from "../reissuance.repository";
import { ReissuanceService } from "../reissuance.service";
import { custIdListingRecordsMock, getMockReissuanceItem } from "./reissuance.controller.spec";

vi.mock("@aws-sdk/client-lambda");

export const repositoryMock = {
  table: {
    query: vi.fn(),
  },
  entity: {
    put: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

export const fakeAddress = {
  address: undefined,
  address1: "123 Main St",
  address2: undefined,
  address3: undefined,
  city: "New York",
  state: "NY",
  postalCode: "12345",
  country: "USA",
} as CentralAddressDto;

const ctx: ContextDto = {
  user: { ID: "mockedUserID", orgID: "dce089a1-4ec9-4d00-85f6-9914f8635dc0", roles: ["CR"] },
} as ContextDto;
const LoggerMock = {
  serviceName: "card-reissuance",
  info: vi.fn(),
  verbose: vi.fn(),
  error: vi.fn(),
};
describe("ReissuanceService", () => {
  let featureFlags: LaunchDarklyClient;
  let reissuanceService: ReissuanceService;
  let reissuanceRepository: ReissuanceRepository;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReissuanceService,
        {
          provide: AppLogger,
          useValue: LoggerMock,
        },
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe",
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
        {
          provide: "FEATURE_FLAGS",
          useValue: () => ({
            getFlagValue: vi.fn().mockResolvedValue({}),
          }),
        },
        {
          provide: MetricsService,
          useValue: {
            cardRenewalPreferencesEdited: vi.fn(),
          },
        },
        {
          provide: UsersService,
          useValue: {
            getAll: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: CardsService,
          useValue: {
            get: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: OrganizationsService,
          useValue: {
            get: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: SQSClientService,
          useValue: {
            send: vi.fn(),
          },
        },
      ],
    }).compile();

    featureFlags = module.get("FEATURE_FLAGS")();
    reissuanceService = module.get<ReissuanceService>(ReissuanceService);
    reissuanceRepository = module.get<ReissuanceRepository>(ReissuanceRepository);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(reissuanceService).toBeDefined();
    expect(featureFlags).toBeDefined();
  });

  it("should get card program entries for an org", async () => {
    const { orgID } = ctx.user;
    const programID = "abcds";
    const PK = `ORGID#${orgID}`;
    const skPrefix = "PROGRAMID#";
    let options = {
      beginsWith: skPrefix,
    };

    const reissuanceItem = getMockReissuanceItem({
      orgID,
      programID,
      isActive: true,
      modifiedAt: "2024-09-23T21:36:42.685Z",
      renewalStatus: RenewalStatus.completed,
    });

    const queryResult: any = {
      Items: [reissuanceItem],
    };

    let req = vi.spyOn(reissuanceRepository.table, "query").mockResolvedValue(queryResult);
    let result = await reissuanceService.getEntitiesByOrg(ctx);
    expect(req).toBeCalledWith(PK, options);
    expect(result).toHaveLength(1);
    let [reissuanceResult] = result;
    expect(reissuanceResult).to.exist;
    expect(reissuanceResult?.expirationYYMM).toEqual(reissuanceItem.expirationYYMM);
    expect(reissuanceResult?.isActive).toEqual(reissuanceItem.isActive);
    expect(reissuanceResult?.orgID).toEqual(reissuanceItem.orgID);
    expect(reissuanceResult?.programID).toEqual(reissuanceItem.programID);
    expect(reissuanceResult?.renewalStatus).toEqual(reissuanceItem.renewalStatus);

    options = {
      beginsWith: `${skPrefix}${programID}`,
    };
    req = vi.spyOn(reissuanceRepository.table, "query").mockResolvedValue(queryResult);
    result = await reissuanceService.getEntitiesByOrg(ctx, programID);
    expect(req).toBeCalledWith(PK, options);
    expect(result).toHaveLength(1);
    [reissuanceResult] = result;
    expect(reissuanceResult).to.exist;
    expect(reissuanceResult?.expirationYYMM).toEqual(reissuanceItem.expirationYYMM);
    expect(reissuanceResult?.isActive).toEqual(reissuanceItem.isActive);
    expect(reissuanceResult?.orgID).toEqual(reissuanceItem.orgID);
    expect(reissuanceResult?.programID).toEqual(reissuanceItem.programID);
    expect(reissuanceResult?.renewalStatus).toEqual(reissuanceItem.renewalStatus);
  });

  it("should get card program entries for an expiration date", async () => {
    const { orgID } = ctx.user;
    const programID = "abcds";
    const PK = "EXPIRATION#2025-01-31";
    const options = {
      index: "GSI1",
    };

    const reissuanceItem = getMockReissuanceItem({
      createdAt: "2024-09-23T21:36:42.685Z",
      entityType: "CARD-REISSUANCE",
      expirationDate: "2025-01-31",
      expirationYYMM: "2501",
      isActive: true,
      modifiedAt: "2024-09-23T21:36:42.685Z",
      orgID,
      programID,
      renewalStatus: RenewalStatus.completed,
    });

    const queryResult: any = {
      Items: [reissuanceItem],
    };

    const req = vi.spyOn(reissuanceRepository.table, "query").mockResolvedValue(queryResult);
    const date = reissuanceService.formatExpirationDate("2501");
    const result = await reissuanceService.getEntitiesByDate(ctx, date);
    expect(req).toBeCalledWith(PK, options);
    expect(result).toHaveLength(1);
    const [reissuanceResult] = result;
    expect(reissuanceResult).to.exist;
    expect(reissuanceResult?.expirationYYMM).toEqual(reissuanceItem.expirationYYMM);
    expect(reissuanceResult?.isActive).toEqual(reissuanceItem.isActive);
    expect(reissuanceResult?.orgID).toEqual(reissuanceItem.orgID);
    expect(reissuanceResult?.programID).toEqual(reissuanceItem.programID);
    expect(reissuanceResult?.renewalStatus).toEqual(reissuanceItem.renewalStatus);
  });

  it("should create new card program", async () => {
    const reissuanceDto = new ReissuanceDto();
    reissuanceDto.expirationYYMM = "2712";
    reissuanceDto.isActive = true;
    reissuanceDto.renewalStatus = RenewalStatus.prep;
    reissuanceDto.programID = "abc";
    reissuanceDto.orgID = ctx.user.orgID;
    const expirationDate = reissuanceService.formatExpirationDate(reissuanceDto.expirationYYMM);

    const createParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `PROGRAMID#${reissuanceDto.programID}`,
      "GSI1-PK": `EXPIRATION#${expirationDate}`,
      "GSI1-SK": `ORGID#${ctx.user.orgID}#PROGRAMID#${reissuanceDto.programID}`,
      centralAddress: reissuanceDto.centralAddress,
      expirationYYMM: reissuanceDto.expirationYYMM,
      expirationDate,
      isActive: reissuanceDto.isActive,
      programID: reissuanceDto.programID,
      renewalStatus: reissuanceDto.renewalStatus,
      orgID: ctx.user.orgID,
      shippingPreference: reissuanceDto.shippingPreference,
    };

    const req = vi.spyOn(reissuanceRepository.entity, "put");
    await reissuanceService.addEntity(ctx, reissuanceDto);
    expect(req).toBeCalledWith(createParams);
  });

  it("should update card program", async () => {
    const shippingPreference = {
      preference: ShippingPreference.central,
      completedBy: [ctx.user.ID],
    };
    const reissuanceDto = new ReissuanceDto();
    reissuanceDto.expirationYYMM = "3112";
    reissuanceDto.isActive = true;
    reissuanceDto.renewalStatus = RenewalStatus.completed;
    reissuanceDto.programID = "abc";
    reissuanceDto.orgID = "mockedOrgID";
    reissuanceDto.shippingPreference = shippingPreference;
    reissuanceDto.centralAddress = fakeAddress;
    const expirationDate = reissuanceService.formatExpirationDate(reissuanceDto.expirationYYMM);

    const updateParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `PROGRAMID#${reissuanceDto.programID}`,
      "GSI1-PK": `EXPIRATION#${expirationDate}`,
      "GSI1-SK": `ORGID#${ctx.user.orgID}#PROGRAMID#${reissuanceDto.programID}`,
      centralAddress: reissuanceDto.centralAddress,
      expirationYYMM: reissuanceDto.expirationYYMM,
      expirationDate,
      isActive: reissuanceDto.isActive,
      programID: reissuanceDto.programID,
      renewalStatus: reissuanceDto.renewalStatus,
      orgID: ctx.user.orgID,
      shippingPreference: reissuanceDto.shippingPreference,
    };

    const reissuanceItem = getMockReissuanceItem({
      orgID: ctx.user.orgID,
      programID: reissuanceDto.programID,
      renewalStatus: RenewalStatus.completed,
    });

    const queryResult: any = {
      Items: [reissuanceItem],
    };

    vi.spyOn(reissuanceRepository.table, "query").mockResolvedValue(queryResult);

    const req = vi.spyOn(reissuanceRepository.entity, "put");
    await reissuanceService.updateEntity(ctx, reissuanceDto.programID, reissuanceDto);
    expect(req).toBeCalledWith(
      expect.objectContaining({
        programID: reissuanceItem.programID,
        renewalStatus: reissuanceItem.renewalStatus,
        orgID: reissuanceItem.orgID,
        PK: updateParams.PK,
        isActive: updateParams.isActive,
      }),
    );
  });

  it("should delete a card program", async () => {
    const req = vi.spyOn(reissuanceRepository.entity, "delete");
    const programID = "1234ac";

    await reissuanceService.deleteEntity(ctx, programID);
    const deleteParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `PROGRAMID#${programID}`,
    };
    expect(req).toBeCalledWith(deleteParams);
  });

  it("should format expiration date", () => {
    let date = reissuanceService.formatExpirationDate("2512");
    expect(date).toEqual("2025-12-31");

    date = reissuanceService.formatExpirationDate("2802");
    expect(date).toEqual("2028-02-29");

    date = reissuanceService.formatExpirationDate("2702");
    expect(date).toEqual("2027-02-28");
  });

  it("should update shipment preferences to central", async () => {
    const programID = "1234ac";
    const shippingPreference = {
      preference: ShippingPreference.central,
      completedBy: [ctx.user.ID],
    };
    const payload = new UpdatableReissuanceShippingPreference();
    payload.shippingPreference = shippingPreference;
    payload.centralAddress = fakeAddress;

    const reissuanceItem = getMockReissuanceItem({ orgID: ctx.user.orgID, programID });

    const queryResult: any = {
      Items: [reissuanceItem],
    };

    vi.spyOn(reissuanceRepository.table, "query").mockResolvedValue(queryResult);

    const req = vi.spyOn(reissuanceRepository.entity, "put");
    await reissuanceService.updateShippingPreference(ctx, programID, payload);
    expect(req).toBeCalledWith({
      ...reissuanceItem,
      ...{
        ...payload,
        shippingPreference: {
          ...shippingPreference,
          lastUpdated: expect.any(String),
        },
      },
    });
  });
});
