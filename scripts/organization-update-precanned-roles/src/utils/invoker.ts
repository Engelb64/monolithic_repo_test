import { Lambda } from "aws-sdk";

import { Utils } from "@core/common";

export class Invoker {
  lambdaFunctionName: string;
  env: string;
  alias: string;
  serviceAccount = {
    orgID: "*",
    loginID: "tools@invoker",
    firstName: "INVOKER",
    lastName: "TOOL",
    emailAddress: "tools-invoker@getcenter.com",
    ID: "INVOKER-TESTING-TOOL",
    cards: [],
    costCenters: [],
    roles: ["CR"],
  };

  constructor(service, alias = "stable", env = "dev") {
    this.env = env;
    this.alias = alias;
    this.lambdaFunctionName = `${service}-v3-0-${this.env}`;
  }

  setUser(user) {
    this.serviceAccount = { ...this.serviceAccount, ...user };
  }

  async send(method, resourcePath, params = {}): Promise<any> {
    const { path, headers, query, body } = params as any;

    const event = {
      httpMethod: method,
      resourcePath,
      path: resourcePath,
      pathParams: path || "",
      queryParams: query || {},
      requestBody: body || {},
      headers: headers || {},
      protectFields: false,
      requestContext: {},
      context: {
        principalID: "INVOKER-TESTING-TOOL",
        requestID: `INVOKER:${method}:${Date.now()}`,
        user: Buffer.from(JSON.stringify(this.serviceAccount)),
      },
    };

    const invokeParams: Lambda.InvocationRequest = {
      FunctionName: this.lambdaFunctionName,
      Qualifier: this.alias,
      Payload: Buffer.from(JSON.stringify(event)),
    };

    const serviceLambda = new Lambda({ region: "us-west-2" });
    let result;

    try {
      result = await serviceLambda.invoke(invokeParams).promise();
      const payload = Buffer.isBuffer(result.Payload)
        ? result.Payload.toString("utf8")
        : result.Payload;

      let response = JSON.parse(payload);

      if (result.FunctionError) {
        const err = response.errorMessage || response;
        console.log("Invoker function error", err);
        throw new Error(err);
      } else {
        if (!response.body) return null;
        response = JSON.parse(response.body);
        if (response?.errorMessage) {
          throw response.errorMessage;
        }

        return response;
      }
    } catch (err) {
      console.log(
        `INVOKER ERROR on ${method} ${this.lambdaFunctionName} ${resourcePath} request`,
        err,
      );
      throw err;
    }
  }

  async sendWithRetry({
    method,
    resourcePath,
    params = {},
    maxRetries = 5,
  }: {
    method: string;
    resourcePath: string;
    maxRetries?: number;
    params?: any;
  }): Promise<any> {
    return await Utils.retryWithDelay(
      async () => await this.send(method, resourcePath, params),
      true,
      maxRetries,
    );
  }
}
