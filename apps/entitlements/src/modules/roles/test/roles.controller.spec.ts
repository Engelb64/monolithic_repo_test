import { HttpException, HttpStatus } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { Request } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Permission } from "@core/access-checker";
import { Role } from "@core/entitlements-sdk";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import { GSI1_PK_KEY, GSI1_SK_KEY } from "../dto/role.constants";
import { GetRolesRequestDto, UpsertRoleRequestDto } from "../dto/role.dto";
import { RolesController } from "../roles.controller";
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
  permissions = [],
  createdAt = DEFAULT_TIMESTAMP,
  modifiedAt = DEFAULT_TIMESTAMP,
  isCustom = false,
  orgID = MOCK_ORG_ID,
  GSI1PK = "",
  GSI1SK = "",
  deletedAt = null,
  userCount = 0,
}: {
  name: string;
  roleID: string;
  GSI1PK?: string;
  GSI1SK?: string;
  createdAt?: string;
  deletedAt?: string | null;
  isCustom?: boolean;
  modifiedAt?: string;
  orgID?: string;
  permissions?: Permission[];
  userCount?: number;
}) => ({
  roleID,
  name,
  permissions,
  createdAt,
  modifiedAt,
  orgID,
  [GSI1_PK_KEY]: GSI1PK,
  [GSI1_SK_KEY]: GSI1SK,
  deletedAt,
  isCustom,
  userCount,
});

const ctx: ContextDto = {
  user: { ID: MOCK_USER_ID, orgID: MOCK_ORG_ID, roles: ["FM"] },
} as ContextDto;

const repositoryMock = {
  table: { query: vi.fn() },
  entity: {
    query: vi.fn().mockResolvedValue({
      Items: [
        { roleID: ROLE_ADMIN_ID, name: ROLE_NAME_ADMIN },
        { roleID: ROLE_USER_ID, name: ROLE_NAME_USER },
      ],
      LastEvaluatedKey: undefined,
    }),
    put: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};
const LoggerMock = {
  serviceName: "roles-service",
  info: vi.fn(),
  verbose: vi.fn(),
  log: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
};

const mockRequest = {
  protocol: "https",
  get: vi.fn((header) => {
    if (header === "host") return "localhost:3000";
    return undefined;
  }),
  originalUrl: "/v3.0/roles",
};

describe("RolesController", () => {
  let controller: RolesController;
  let service: RolesService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [RolesController],
      providers: [
        RolesService,
        { provide: EntitlementsRepository, useValue: repositoryMock },
        { provide: AppLogger, useValue: LoggerMock },
        { provide: ConfigService, useValue: {} },
        { provide: MetricsService, useValue: {} },
        {
          provide: LambdaService,
          useValue: {
            invokeLambda: () => Promise.resolve([]),
          },
        },
      ],
    }).compile();

    controller = module.get<RolesController>(RolesController);
    service = module.get<RolesService>(RolesService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("getAllRoles", () => {
    it("should return all roles", async () => {
      const mockRoles = [
        mockRolesItem({ roleID: ROLE_ADMIN_ID, name: ROLE_NAME_ADMIN }),
        mockRolesItem({ roleID: ROLE_USER_ID, name: ROLE_NAME_USER }),
      ] as unknown as Role[];
      vi.spyOn(service, "getAllRoles").mockResolvedValue({
        items: mockRoles,
        totalCount: mockRoles.length,
      });

      const queryParams: GetRolesRequestDto = { query: ROLE_NAME_ADMIN };

      const result = await controller.getAllRoles(
        ctx,
        mockRequest as unknown as Request,
        queryParams,
      );

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.getAllRoles).toHaveBeenCalledWith({
        ctx,
        requestOptions: {
          query: ROLE_NAME_ADMIN,
        },
      });

      expect(result).toEqual({
        items: mockRoles,
        pagination: {
          first: "https://localhost:3000/v3.0/roles",
          limit: 25,
          next: null,
          offset: null,
          pages: 1,
          previous: "https://localhost:3000/v3.0/roles",
          previousOffset: null,
          totalItems: mockRoles.length,
        },
      });
    });

    it("should handle errors", async () => {
      const queryParams: GetRolesRequestDto = { limit: 10, query: "TEST" };

      vi.spyOn(service, "getAllRoles").mockRejectedValue(
        new HttpException("Error retrieving roles", HttpStatus.INTERNAL_SERVER_ERROR),
      );

      await expect(
        controller.getAllRoles(ctx, mockRequest as unknown as Request, queryParams),
      ).rejects.toThrow("Error retrieving roles");
    });
  });

  describe("updateRole", () => {
    // TODO: Fix this test
    // it("should update a role", async () => {
    //   const updateDto: UpdateRoleSegmentDto = {
    //     ID: ROLE_ADMIN_ID,
    //     name: "Updated Role",
    //     permissions: [],
    //   };
    //   vi.spyOn(service, "updateRole").mockResolvedValue(updateDto);

    //   const result = await controller.updateRole(ctx, ROLE_ADMIN_ID, updateDto);

    //   // eslint-disable-next-line @typescript-eslint/unbound-method
    //   expect(service.updateRole).toHaveBeenCalledWith(ctx, ROLE_ADMIN_ID, updateDto);
    //   expect(result).toBe("Role updated successfully");
    // });

    it("should handle update errors", async () => {
      const updateDto: UpsertRoleRequestDto = {
        name: "Updated Role",
        permissions: [],
      };
      vi.spyOn(service, "updateRole").mockRejectedValue(new Error("Error updating role"));

      await expect(controller.updateRole(ctx, ROLE_ADMIN_ID, updateDto)).rejects.toThrow(
        "Error updating role",
      );
    });
  });

  describe("getRoleById", () => {
    it("should return a role by ID", async () => {
      const mockRole = mockRolesItem({ roleID: ROLE_ADMIN_ID, name: ROLE_NAME_ADMIN });

      vi.spyOn(service, "getRoleByID").mockResolvedValue(mockRole as unknown as Role);

      const result = await controller.getRole(ctx, ROLE_ADMIN_ID);
      expect(service.getRoleByID).toHaveBeenCalledWith(ctx, ROLE_ADMIN_ID);
      expect(result).toEqual(mockRole);
    });

    it("should throw Error if role is not found", async () => {
      vi.spyOn(service, "getRoleByID").mockRejectedValue(new Error("Role not found"));

      await expect(controller.getRole(ctx, ROLE_ADMIN_ID)).rejects.toThrow(
        new Error("Role not found"),
      );
    });
  });

  describe("createRole", () => {
    it("should create a new role", async () => {
      const roleDto = { name: "Test Role", permissions: [] };
      const createdRole = { roleID: ROLE_USER_ID, orgID: ctx.user.orgID, ...roleDto };

      vi.spyOn(service, "createRole").mockResolvedValue(createdRole as unknown as Role);

      const result = await controller.createRole(ctx, roleDto);

      expect(service.createRole).toHaveBeenCalledWith(ctx, roleDto);
      expect(result).toEqual(createdRole);
    });
  });
});
