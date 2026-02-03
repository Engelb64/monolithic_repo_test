import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { Users } from "@core/center-sdk";
import { ApiResponse, RoleCode } from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";

import { Service } from "../service";

describe("Service.isUserSanctionsRejectedOrRegionBlocked", () => {
  const mockCtx = {
    logger: {
      error: vi.fn(),
    },
  } as any;

  beforeAll(() => {
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("should return true when user has SanctionStatus.Rejected", async () => {
    const mockUser = {
      ID: "user123",
      sanctionStatus: SanctionStatus.Rejected,
    };
    const getUserSpy = vi.spyOn(Users, "getByID_private").mockResolvedValue(mockUser as any);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(true);
    expect(getUserSpy).toHaveBeenCalledWith("user123", mockCtx);
  });

  it("should return true when user has SanctionStatus.RegionBlocked", async () => {
    const mockUser = {
      ID: "user123",
      sanctionStatus: SanctionStatus.RegionBlocked,
    };
    const getUserSpy = vi.spyOn(Users, "getByID_private").mockResolvedValue(mockUser as any);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(true);
    expect(getUserSpy).toHaveBeenCalledWith("user123", mockCtx);
  });

  it("should return false when user has other sanction status", async () => {
    const mockUser = {
      ID: "user123",
      sanctionStatus: "Approved",
    };
    const getUserSpy = vi.spyOn(Users, "getByID_private").mockResolvedValue(mockUser as any);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(false);
    expect(getUserSpy).toHaveBeenCalledWith("user123", mockCtx);
  });

  it("should return false when user has no sanction status", async () => {
    const mockUser = {
      ID: "user123",
      sanctionStatus: undefined,
    };
    const getUserSpy = vi.spyOn(Users, "getByID_private").mockResolvedValue(mockUser as any);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(false);
    expect(getUserSpy).toHaveBeenCalledWith("user123", mockCtx);
  });

  it("should return false when user is not found", async () => {
    const getUserSpy = vi.spyOn(Users, "getByID_private").mockResolvedValue(undefined);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(false);
    expect(getUserSpy).toHaveBeenCalledWith("user123", mockCtx);
  });

  it("should return false and log error when an exception occurs", async () => {
    const mockError = new Error("Database error");
    vi.spyOn(Users, "getByID_private").mockRejectedValue(mockError);

    const result = await Service.isUserSanctionsRejectedOrRegionBlocked(mockCtx, "user123");

    expect(result).toBe(false);
    expect(mockCtx.logger.error).toHaveBeenCalledWith("Failed to check user sanctions status", {
      error: mockError,
      userID: "user123",
    });
  });
});

describe("Service.validateSanctionsForCardOperation", () => {
  const mockCtx = {
    user: {
      ID: "requester123",
      hasRole: vi.fn(),
      roles: ["FM"],
    },
    logger: {
      warn: vi.fn(),
    },
  } as any;

  beforeAll(() => {
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  describe("when user is not sanctions rejected or region blocked", () => {
    beforeAll(() => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(false);
    });

    it("should not throw error for issue operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for replace operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "replace"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for create operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for create-replacement operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create-replacement"),
      ).resolves.not.toThrow();
    });
  });

  describe("when user is sanctions rejected and requester is FM", () => {
    beforeAll(() => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(true);
      mockCtx.user.hasRole.mockImplementation((role: RoleCode) => role === RoleCode.FM);
    });

    it("should throw forbidden error for issue operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to issue card at this time",
        getError: () => new Error("Unable to issue card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to issue card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).rejects.toThrow();

      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        "Card issue blocked due to sanctions rejection",
        {
          cardholderID: "user123",
          requesterID: "requester123",
          requesterRoles: ["FM"],
        },
      );

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to issue card at this time");
    });

    it("should throw forbidden error for replace operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to replace card at this time",
        getError: () => new Error("Unable to replace card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to replace card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "replace"),
      ).rejects.toThrow();

      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        "Card replace blocked due to sanctions rejection",
        {
          cardholderID: "user123",
          requesterID: "requester123",
          requesterRoles: ["FM"],
        },
      );

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to replace card at this time");
    });

    it("should throw forbidden error for create operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to create card at this time",
        getError: () => new Error("Unable to create card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to create card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create"),
      ).rejects.toThrow();

      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        "Card create blocked due to sanctions rejection",
        {
          cardholderID: "user123",
          requesterID: "requester123",
          requesterRoles: ["FM"],
        },
      );

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to create card at this time");
    });

    it("should throw forbidden error for create-replacement operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to create replacement card at this time",
        getError: () => new Error("Unable to create replacement card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to create replacement card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create-replacement"),
      ).rejects.toThrow();

      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        "Card create-replacement blocked due to sanctions rejection",
        {
          cardholderID: "user123",
          requesterID: "requester123",
          requesterRoles: ["FM"],
        },
      );

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to create replacement card at this time");
    });
  });

  describe("when user is sanctions rejected and requester is travelArranger", () => {
    beforeAll(() => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(true);
      mockCtx.user.hasRole.mockImplementation((role: RoleCode) => role === RoleCode.travelArranger);
    });

    it("should throw forbidden error for issue operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to issue card at this time",
        getError: () => new Error("Unable to issue card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to issue card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).rejects.toThrow();

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to issue card at this time");
    });

    it("should throw forbidden error for replace operation", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Unable to replace card at this time",
        getError: () => new Error("Unable to replace card at this time"),
        toJSON: () => ({ statusCode: 403, body: "Unable to replace card at this time" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "replace"),
      ).rejects.toThrow();

      expect(forbiddenSpy).toHaveBeenCalledWith("Unable to replace card at this time");
    });
  });

  describe("when user is sanctions rejected but requester is not FM or travelArranger", () => {
    beforeAll(() => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(true);
      mockCtx.user.hasRole.mockImplementation((role: RoleCode) => role === RoleCode.SP);
    });

    it("should not throw error for issue operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for replace operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "replace"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for create operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create"),
      ).resolves.not.toThrow();
    });

    it("should not throw error for create-replacement operation", async () => {
      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create-replacement"),
      ).resolves.not.toThrow();
    });
  });

  describe("when user is region blocked and requester is FM", () => {
    beforeAll(() => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(true);
      mockCtx.user.hasRole.mockImplementation((role: RoleCode) => role === RoleCode.FM);
    });

    it("should throw forbidden error for all operations", async () => {
      const mockApiResponse = {
        isApiResponse: true,
        statusCode: 403,
        body: "Forbidden",
        getError: () => new Error("Forbidden"),
        toJSON: () => ({ statusCode: 403, body: "Forbidden" }),
      };

      const forbiddenSpy = vi
        .spyOn(ApiResponse, "forbidden")
        .mockReturnValue(mockApiResponse as any);

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).rejects.toThrow();

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "replace"),
      ).rejects.toThrow();

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create"),
      ).rejects.toThrow();

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "create-replacement"),
      ).rejects.toThrow();

      expect(forbiddenSpy).toHaveBeenCalledTimes(4);
    });
  });

  describe("edge cases", () => {
    it("should handle when hasRole method throws error", async () => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockResolvedValue(true);
      mockCtx.user.hasRole.mockImplementation(() => {
        throw new Error("Role check failed");
      });

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).rejects.toThrow("Role check failed");
    });

    it("should handle when isUserSanctionsRejectedOrRegionBlocked throws error", async () => {
      vi.spyOn(Service, "isUserSanctionsRejectedOrRegionBlocked").mockRejectedValue(
        new Error("Sanctions check failed"),
      );

      await expect(
        Service.validateSanctionsForCardOperation(mockCtx, "user123", "issue"),
      ).rejects.toThrow("Sanctions check failed");
    });
  });
});
