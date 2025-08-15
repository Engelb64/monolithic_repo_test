import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { SQSEvent } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import {
  AppLogger,
  CardsService,
  ContextDto,
  OrganizationsService,
  SQSClientService,
  UsersService,
} from "@core/nestjs-shared";

import { ReissuanceRepository } from "../../reissuance/reissuance.repository";
import { ReissuanceService } from "../../reissuance/reissuance.service";
import { custIdListingRecordsMock } from "../../reissuance/tests/reissuance.controller.spec";
import { repositoryMock } from "../../reissuance/tests/reissuance.service.spec";
import { ReissuanceCreatorService } from "../reissuanceCreator.service";

vi.mock("@aws-sdk/client-lambda");

describe("CommunicationsService", () => {
  let service: ReissuanceCreatorService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReissuanceCreatorService,
        ReissuanceService,
        {
          provide: AppLogger,
          useValue: {
            serviceName: "card-reissuance-creator",
            verbose: vi.fn(),
          },
        },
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

    service = moduleRef.get<ReissuanceCreatorService>(ReissuanceCreatorService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should handleEvent", async () => {
    const ctx = {
      user: {
        orgID: "orgID",
      },
      service: "card-reissuance-creator",
    } as ContextDto;
    const event = {
      Records: [
        {
          body: JSON.stringify({
            body: {
              action: "create",
              params: {
                orgID: "orgID",
                cardProgramID: "X-63A|DGNFV",
              },
            },
          }),
        },
      ],
    } as SQSEvent;
    const response = await service.handleEvent(ctx, event);
    expect(response).toBeDefined();
  });
});
