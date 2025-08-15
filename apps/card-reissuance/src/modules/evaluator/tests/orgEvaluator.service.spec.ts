import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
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
import { ComdataAPINest } from "@core/processor-client";

import { ReissuanceRepository } from "../../reissuance/reissuance.repository";
import { ReissuanceService } from "../../reissuance/reissuance.service";
import { OrgEvaluatorService } from "../orgEvaluator.service";

describe("OrgEvaluatorService", () => {
  let service: OrgEvaluatorService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
        {
          provide: ReissuanceRepository, // Provide the ReissuanceRepository
          useValue: {
            // Mock implementation of ReissuanceRepository methods
            entity: {
              put: vi.fn(),
              delete: vi.fn(),
            },
            table: {
              query: vi.fn(),
              scan: vi.fn(),
            },
          },
        },
        ReissuanceService,
        OrgEvaluatorService,
        {
          provide: "COMDATA_API",
          useFactory: (configService: ConfigService, logger: AppLogger) => (ctx: ContextDto) => {
            return new ComdataAPINest({
              ctx,
              logger,
              env: configService.get<string>("CID_DB_ENV"),
            });
          },
          inject: [ConfigService, AppLogger],
        },
        {
          provide: "FEATURE_FLAGS",
          useValue: () => ({
            getFlagValue: async (
              _data: {
                organization: { key: string };
              },
              _key: string,
            ) => {
              return Promise.resolve(false);
            },
          }),
        },
        {
          provide: MetricsService,
          useValue: {
            cardRenewalPreferencesEdited: vi.fn(),
          },
        },
        {
          provide: AppLogger,
          useValue: {
            serviceName: "card-reissuance",
          },
        },
        {
          provide: SQSClientService,
          useValue: {
            send: vi.fn(),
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

    service = moduleRef.get<OrgEvaluatorService>(OrgEvaluatorService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });
});
