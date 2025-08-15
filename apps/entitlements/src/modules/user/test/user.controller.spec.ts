import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { SyncUserRolesRequestDto } from "../dto/user.dto";
import { UserController } from "../user.controller";
import { UserRepository } from "../user.repository";
import { UserService } from "../user.service";

vi.mock("@aws-sdk/client-lambda");

export const getMockUserItem = ({
  id,
  name,
  isCustom,
}: {
  id: string;
  isCustom: boolean;
  name: string;
}) => ({
  id,
  name,
  isCustom,
});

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

describe("UserController", () => {
  let userController: UserController;

  const mockUserService = {
    getRolesByUser: vi.fn(),
    syncUserRoles: vi.fn(),
  };

  const mockLogger = {
    verbose: vi.fn(),
    error: vi.fn(),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        { provide: UserService, useValue: mockUserService },
        { provide: AppLogger, useValue: mockLogger },
        {
          provide: ConfigService,
          useValue: {
            get: () => "http://localhost:3000/pipe.json",
          },
        },
        {
          provide: UserRepository,
          useValue: repositoryMock,
        },
      ],
    }).compile();

    userController = moduleRef.get<UserController>(UserController);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(userController).toBeDefined();
  });

  describe("syncUserRoles", () => {
    it("should sync user to roles", async () => {
      const mockCtx = { user: { orgID: "123" } } as ContextDto;
      const mockUserDto: SyncUserRolesRequestDto = {
        id: "10",
        orgId: "2000",
        firstName: "testfirst1",
        lastName: "testlast1",
        avatarBackgroundColor: "fff",
        roles: ["400"],
      };
      const mockEntity = getMockUserItem({ id: "400", name: "testrolename", isCustom: true });
      mockUserService.syncUserRoles.mockResolvedValue([mockEntity]);

      const result = await userController.syncUserRoles(mockCtx, mockUserDto.id, mockUserDto);

      expect(mockUserService.syncUserRoles).toHaveBeenCalledWith(mockCtx, mockUserDto);
      expect(result).toEqual([mockEntity]);
    });
  });
});
