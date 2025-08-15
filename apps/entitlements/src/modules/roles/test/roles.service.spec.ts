import { ConfigService } from "@nestjs/config";
import { Test, TestingModule } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// import { Permission } from "@core/access-checker";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import { EntitlementsRepository } from "../roles.repository";
import { RolesService } from "../roles.service";

vi.mock("@aws-sdk/client-lambda");

const MOCK_ORG_ID = "dce089a1-4ec9-4d00-85f6-9914f8635dc0";
const MOCK_USER_ID = "mockedUserID";
const ROLE_ADMIN_ID = "ROLE#1";
const ROLE_USER_ID = "ROLE#2";
const ROLE_NAME_ADMIN = "Admin";
const ROLE_NAME_USER = "User";
const DEFAULT_TIMESTAMP = "2024-09-23T21:36:42.685Z";

const mockRolesItem = ({
  roleID,
  name,
  isCustom = false,
  orgID = MOCK_ORG_ID,
  createdAt = DEFAULT_TIMESTAMP,
  modifiedAt = DEFAULT_TIMESTAMP,
}: {
  name: string;
  roleID: string;
  createdAt?: string;
  isCustom?: boolean;
  modifiedAt?: string;
  orgID?: string;
}) => ({
  roleID,
  name,
  isCustom,
  orgID,
  createdAt,
  modifiedAt,
});

const ctx: ContextDto = {
  user: { ID: MOCK_USER_ID, orgID: MOCK_ORG_ID, roles: ["ADMIN"] },
} as ContextDto;

const repositoryMock = {
  entity: {
    query: vi.fn().mockResolvedValue({
      Items: [
        { roleID: ROLE_ADMIN_ID, name: ROLE_NAME_ADMIN },
        { roleID: ROLE_USER_ID, name: ROLE_NAME_USER },
      ],
      LastEvaluatedKey: undefined,
    }),
  },
};

const LoggerMock = {
  serviceName: "roles-service",
  info: vi.fn(),
  verbose: vi.fn(),
  error: vi.fn(),
};

describe("RolesService - getAllRoles", () => {
  let service: RolesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: AppLogger, useValue: LoggerMock },
        { provide: ConfigService, useValue: { get: () => "http://localhost:3000/config" } },
        { provide: EntitlementsRepository, useValue: repositoryMock },
        { provide: MetricsService, useValue: { roleCreated: vi.fn() } },
        {
          provide: LambdaService,
          useValue: {
            invokeLambda: () => Promise.resolve([]),
          },
        },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should fetch all roles without filters", async () => {
    const roles = await service.getAllRoles({ ctx });

    expect(repositoryMock.entity.query).toHaveBeenCalled();
    expect(roles.items.length).toBe(2);
    expect(roles.items[0]?.name).toBe(ROLE_NAME_ADMIN);
  });

  it("should apply `query` filtering after retrieving results", async () => {
    repositoryMock.entity.query.mockResolvedValue({
      Items: [
        mockRolesItem({ roleID: ROLE_ADMIN_ID, name: ROLE_NAME_ADMIN }),
        mockRolesItem({ roleID: ROLE_USER_ID, name: ROLE_NAME_USER }),
      ],
    });

    const roles = await service.getAllRoles({
      ctx,
      requestOptions: { query: "Admin" },
    });

    expect(roles.items.length).toBe(1);
    expect(roles.items[0]?.name).toBe("Admin");
  });

  it("should return empty list if no roles found", async () => {
    repositoryMock.entity.query.mockResolvedValue({ Items: [] });

    const roles = await service.getAllRoles({ ctx });

    expect(roles.items.length).toBe(0);
  });

  it("should handle errors gracefully", async () => {
    repositoryMock.entity.query.mockRejectedValue(new Error("Database error"));

    await expect(service.getAllRoles({ ctx })).rejects.toThrow("Database error");
  });
});
