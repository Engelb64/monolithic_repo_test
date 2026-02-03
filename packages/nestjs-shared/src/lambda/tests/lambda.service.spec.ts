import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Utils } from "@core/common";

import { ContextDto } from "../../context";
import { LambdaService } from "../lambda.service";

vi.mock("@aws-sdk/client-lambda");

describe("LoggerService", () => {
  let loggerService: LambdaService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [LambdaService],
    }).compile();

    loggerService = await moduleRef.resolve<LambdaService>(LambdaService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(loggerService).toBeDefined();
  });

  it("Should generate event from params", () => {
    const ctx = { user: { ID: "123" }, service: "oauth" } as ContextDto;
    const result = loggerService.generateEvent(ctx, {
      httpMethod: "GET",
      resourcePath: "/v3.0/users",
      pathParams: {
        fieldID: "123",
      },
      queryParams: {
        showDeleted: false,
      },
    });
    expect(result).toEqual({
      httpMethod: "GET",
      resourcePath: "/v3.0/users",
      pathParams: {
        fieldID: "123",
      },
      queryParams: {
        showDeleted: "false",
      },
      headers: {},
      requestBody: {},
      protectFields: false,
      context: {
        principalID: ctx.user?.ID,
        requestID: "UNSET-REQUESTID",
        user: Utils.base64Encode(JSON.stringify(ctx.user)),
        timeout: 10000,
        caller: ctx.service,
        calledBy: [ctx.service],
      },
    });
  });
});
