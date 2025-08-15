import { Lambda } from "aws-sdk";
import { v4 } from "uuid";

import { RoleCode, type IUser } from "@core/common";
import type { ILogger } from "@core/logger";

export class Request {
  readonly logger: ILogger;
  readonly lambdaFunctionName: string;
  readonly env: string = "dev";
  protected serviceAccount: Partial<IUser> = {
    orgID: "*",
    loginID: "diag-tool@getcenter.com",
    firstName: "DIAG",
    lastName: "TOOL",
    emailAddress: "diag-tool@getcenter.com",
    ID: "DIAG-TOOL",
    cards: [],
    roles: [RoleCode.CR],
  };

  constructor(logger: ILogger, service: string, env?: string) {
    this.logger = logger;
    this.env = env || process.env.TSID_ENVIRONMENT || "dev";
    this.lambdaFunctionName = `${service}-v3-0-${this.env}`;
  }

  protected setUser(user: Partial<IUser>) {
    this.serviceAccount = { ...this.serviceAccount, ...user };
  }

  protected async get(
    resourcePath: string,
    pathParams?: Record<string, unknown>,
    queryParams?: Record<string, unknown>,
  ) {
    const event = {
      httpMethod: "GET",
      resourcePath,
      pathParams: pathParams || {},
      queryParams: queryParams || {},
      requestBody: {},
      protectFields: false,
      context: {
        principalID: "DIAG-TOOL",
        requestID: `DIAG-TOOL:${v4()}`,
        user: Buffer.from(JSON.stringify(this.serviceAccount)),
      },
    };

    const invokeParams = {
      FunctionName: this.lambdaFunctionName,
      Payload: Buffer.from(JSON.stringify(event)),
    };

    const data = await new Lambda({ region: "us-west-2", httpOptions: { timeout: 60000 } })
      .invoke(invokeParams)
      .promise();

    const payload = Buffer.isBuffer(data.Payload)
      ? data.Payload.toString("utf8")
      : (data.Payload as string);

    let response = JSON.parse(payload);

    if (data.FunctionError) {
      const error = response.errorMessage || response;

      throw new Error(error);
    } else {
      try {
        response = JSON.parse(response.body);
      } catch {
        /* empty */
      }

      return response;
    }
  }
}
