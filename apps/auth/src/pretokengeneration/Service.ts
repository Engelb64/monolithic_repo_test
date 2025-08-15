import type * as AWS from "aws-sdk";

import type { IOrganization } from "@core/center-sdk";
import type { IEventContext, IUser } from "@core/common";

export type UserInfo = Pick<IUser, "ID" | "firstName" | "lastName" | "orgID" | "roles" | "loginID">;
export type OrgInfo = Pick<IOrganization, "ID" | "name" | "sandbox">;
export type LambdaContext = Pick<IEventContext, "principalID" | "user"> & { timeout: number };

export type CognitoEvent = {
  callerContext: {
    awsSdkVersion: string;
    clientId: string;
  };
  region: string;
  request: {
    groupConfiguration: {
      groupsToOverride: [];
      iamRolesToOverride: [];
      preferredRole: null;
    };
    userAttributes: {
      "cognito:user_status": string;
      "custom:orgid": string;
      "custom:userid": string;
      email: string;
      name: string;
      sub: string;
      "custom:tokenuserid"?: string;
    };
  };
  response: {
    claimsOverrideDetails: {
      claimsToAddOrOverride: {
        "custom:orgname": string;
        "custom:roles": string;
        "custom:sandbox": boolean;
        "custom:orgid"?: string;
        "custom:userid"?: string;
      };
    };
  };
  triggerSource: string;
  userName: string;
  userPoolId: string;
  version: string;
};

export type UpdateEventParams = {
  event: CognitoEvent;
  orgInfo: OrgInfo;
  userInfo: UserInfo;
  parallelSessionsData?: {
    orgID: string;
    userID: string;
  };
};

type InvokeLambdaParams = {
  env: string;
  functionName: string;
  lambda: AWS.Lambda;
  lambdaAPIRequest: {
    context: LambdaContext;
    httpMethod: string;
    resourcePath: string;
    pathParams?: Record<string, string>;
    queryParams?: Record<string, string>;
  };
};

export class Service {
  static getContext(user: UserInfo): LambdaContext {
    return {
      principalID: user.ID,
      user: Buffer.from(JSON.stringify(user)).toString("base64"),
      timeout: 60000,
    };
  }

  static getUser(event: CognitoEvent, refreshTokenUserId?: string | null): UserInfo {
    const orgID = event.request.userAttributes["custom:orgid"];
    const userID = event.request.userAttributes["custom:userid"];
    const { name, email: loginID } = event.request.userAttributes;
    const ID = refreshTokenUserId || userID;

    const userNameParts = name.split(",");
    const lastName = userNameParts[0]?.trim() ?? "Unknown";
    const firstName = userNameParts[1]?.trim() ?? "Unknown";

    return {
      ID,
      firstName,
      lastName,
      loginID,
      orgID,
      roles: [],
    };
  }

  static getRefreshTokenUserId(event: CognitoEvent): string | null {
    return event.request.userAttributes["custom:tokenuserid"] || null;
  }

  static async invokeLambda<T extends { body?: unknown }>({
    lambda,
    env,
    functionName,
    lambdaAPIRequest,
  }: InvokeLambdaParams): Promise<T> {
    const fullFunctionName = `${functionName}-${env.toLowerCase()}`;

    const data = await lambda
      .invoke({
        FunctionName: fullFunctionName,
        InvocationType: "RequestResponse",
        Payload: JSON.stringify(lambdaAPIRequest),
        Qualifier: "stable",
      })
      .promise();

    const payload = data.Payload as string;
    const statusCode = data.StatusCode;
    if (statusCode !== 200) throw `Error ${statusCode} invoking lambda.`;

    const response = JSON.parse(payload) as T;

    if (response.body) response.body = JSON.parse(response.body as string) as keyof T;

    return response;
  }

  static updateEvent({
    event,
    orgInfo,
    userInfo,
    parallelSessionsData,
  }: UpdateEventParams): CognitoEvent {
    event.response = {
      claimsOverrideDetails: {
        claimsToAddOrOverride: {
          "custom:orgname": orgInfo.name,
          "custom:roles": userInfo.roles.toString(),
          "custom:sandbox": orgInfo.sandbox === true,
        },
      },
    };

    if (parallelSessionsData) {
      event.response.claimsOverrideDetails.claimsToAddOrOverride["custom:orgid"] =
        parallelSessionsData.orgID;
      event.response.claimsOverrideDetails.claimsToAddOrOverride["custom:userid"] =
        parallelSessionsData.userID;
    }

    return event;
  }
}
