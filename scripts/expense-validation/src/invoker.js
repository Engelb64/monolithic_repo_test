const { Lambda, config: awsConfig } = require("aws-sdk");
const { ProxyAgent } = require("proxy-agent");

// Disable the "migrate to aws-sdk v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

const proxyUrl =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy;
if (proxyUrl) {
  awsConfig.update({
    httpOptions: {
      agent: new ProxyAgent(),
    },
  });
}

class Invoker {
  lambdaFunctionName = "";
  env = "dev";
  serviceAccount = {
    orgID: "*",
    loginID: "expense-validation-script@invoker",
    firstName: "expense",
    lastName: "validation",
    emailAddress: "expense-validation-script@invoker",
    ID: "expense-validation-script",
    cards: [],
    roles: ["CR"],
  };

  constructor(service, alias = "stable", env = "dev") {
    this.env = env;
    this.lambdaFunctionName = `${service}-v3-0-${this.env}${alias ? `:${alias}` : ""}`;
  }

  setUser(user) {
    this.serviceAccount = { ...this.serviceAccount, ...user };
  }

  async send(method, resourcePath, params = {}) {
    const { path, query, body, headers } = params;
    const event = {
      httpMethod: method,
      resourcePath: resourcePath,
      pathParams: path || {},
      queryParams: query || {},
      requestBody: body || {},
      headers: headers || {},
      protectFields: false,
      context: {
        principalID: "expense-validation-script",
        requestID: `expense-validation:${method}:${Date.now()}`,
        user: Buffer.from(JSON.stringify(this.serviceAccount)),
      },
    };

    const invokeParams = {
      FunctionName: this.lambdaFunctionName,
      Payload: Buffer.from(JSON.stringify(event)),
    };

    const serviceLambda = new Lambda({ region: "us-west-2" });
    const data = await serviceLambda.invoke(invokeParams).promise();

    let payload;
    if (Buffer.isBuffer(data.Payload)) {
      payload = data.Payload.toString("utf-8");
    } else {
      payload = data.Payload;
    }

    let response = JSON.parse(payload);

    if (data.FunctionError) {
      const err = response.errorMessage || response;
      throw new Error(err);
    } else {
      try {
        response = JSON.parse(response.body);
      } catch (err) {}

      return response;
    }
  }
}
module.exports = Invoker;
