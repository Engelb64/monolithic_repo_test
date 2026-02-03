import type { APIGatewayAuthorizerResult, StatementEffect } from "aws-lambda";

import { parseARN, Utils, type User } from "@core/common";

/**
 * A variation on the API Gateway Statement type with the specific properties that we use.
 * This helps ensure that typing in isDuplicateAction() is straightforward.
 */
type TAuthorizerStatement = {
  Action: string;
  Effect: StatementEffect;
  Resource: string;
};

const ALLOW: StatementEffect = "Allow";
const DENY: StatementEffect = "Deny";

export class Authorizer {
  doc: APIGatewayAuthorizerResult;

  private accountID: string;
  private apiStage: string;
  private region: string;
  private _allowAll: boolean | null = null;

  constructor(methodARN: string, user: User.IUser) {
    const { accountID, region, resourceID } = parseARN(methodARN);

    this.accountID = accountID;
    this.region = region;

    // For format details, see the unit tests for parseARN() or:
    // https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-control-access-using-iam-policies-to-invoke-api.html
    const [_apiId, apiStage, _httpMethod] = resourceID.split("/");
    this.apiStage = apiStage ?? "";

    this.doc = {
      principalId: user.ID,
      policyDocument: {
        Version: "2012-10-17",
        Statement: [],
      },
      context: {
        // AWS requires that we base64-encode the JSON string of the user context
        user: Utils.base64Encode(JSON.stringify(user)),
      },
    };
  }

  setUser(user: User.IUser): void {
    this.doc.context!.user = Utils.base64Encode(JSON.stringify(user));
  }

  /**
   * Note: allowAll should only ever be applied to CR users.
   */
  allowAll(): void {
    if (this._allowAll === false) {
      throw new Error("Cannot call allowAll() after adding individual statements");
    }
    this._allowAll = true;

    //"arn:aws:execute-api:us-west-2:185531107109:moxwlzrk66/*/GET/"
    const deleteAllResources = this.createResource("DELETE", "*", "*");
    const deleteAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: deleteAllResources,
    };

    const getAllResources = this.createResource("GET", "*", "*");
    const getAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: getAllResources,
    };

    const optionsAllResources = this.createResource("OPTIONS", "*", "*");
    const optionsAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: optionsAllResources,
    };

    const postAllResources = this.createResource("POST", "*", "*");
    const postAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: postAllResources,
    };

    const putAllResources = this.createResource("PUT", "*", "*");
    const putAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: putAllResources,
    };

    const patchAllResources = this.createResource("PATCH", "*", "*");
    const patchAllStatement: TAuthorizerStatement = {
      Effect: ALLOW,
      Action: "execute-api:Invoke",
      Resource: patchAllResources,
    };

    this.doc.policyDocument.Statement = [
      deleteAllStatement,
      getAllStatement,
      optionsAllStatement,
      postAllStatement,
      putAllStatement,
      patchAllStatement,
    ];
  }

  allow(httpMethod: string, path: string, apiID: string): void {
    this.addStatement(ALLOW, httpMethod, path, apiID);
  }

  deny(httpMethod: string, path: string, apiID: string): void {
    this.addStatement(DENY, httpMethod, path, apiID);
  }

  // eslint-disable-next-line max-params
  private addStatement(
    effect: StatementEffect,
    httpMethod: string,
    path: string,
    apiID: string,
  ): void {
    if (this._allowAll) {
      throw new Error("Cannot call addStatement() after using allowAll()");
    }
    this._allowAll = false;

    const resource = this.createResource(httpMethod, path, apiID);
    const statement: TAuthorizerStatement = {
      Effect: effect,
      Action: "execute-api:Invoke",
      Resource: resource,
    };

    if (!this.isDuplicateStatement(statement)) {
      this.doc.policyDocument.Statement.push(statement);
    }
  }

  private createResource(httpMethod: string, path: string, apiID: string): string {
    return (
      "arn:aws:execute-api:" +
      this.region +
      ":" +
      this.accountID +
      ":" +
      apiID +
      "/" +
      this.apiStage +
      "/" +
      httpMethod +
      "/" +
      path
    );
  }

  private isDuplicateStatement(statement: any): any {
    for (const s of this.doc.policyDocument.Statement as TAuthorizerStatement[]) {
      if (s.Action === statement.Action && s.Resource === statement.Resource) {
        return true;
      }
    }
    return false;
  }

  public getResponse(): APIGatewayAuthorizerResult {
    if (!this.doc.policyDocument.Statement?.length) {
      this.doc.policyDocument.Statement = [
        {
          Action: "execute-api:Invoke",
          Effect: DENY,
          Resource: "*",
        },
      ];
    }

    return this.doc;
  }
}
