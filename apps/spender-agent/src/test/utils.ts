import fs from "fs";
import { expect } from "vitest";

import { Utils, type IContext } from "@core/common";
import { Mocks, type IApiCaller } from "@core/test-utils";
import { ServiceRequest } from "@core/test-utils/src/Mocks";

import packageJSON from "../../package.json";
import SpenderAgentUtils from "../lib/Utils";
import { MockExpensesList } from "./MockData";

export class MockServiceRequest extends ServiceRequest {
  send() {
    switch (this.resourcePath) {
      case "/v3.0": {
        return Promise.resolve(MockExpensesList);
      }
      case "/v3.0/me": {
        return Promise.resolve(
          this.lambdaFunctionName === "users-v3-0-dev:mock" ? this.ctx.user : MockExpensesList,
        );
      }
      case "/v3.0/{expenseID}": {
        return Promise.resolve();
      }
      case "/v3.0/{organizationID}": {
        return Promise.resolve({ name: "Org Name" });
      }
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

export class S3 {
  static getSignedURI(params) {
    return `https://${params.Bucket}.s3-us-west-2.amazonaws.com/${params.Key}`;
  }

  static async putObject(params) {
    const s3 = new Mocks.S3({ region: "us-west-2" });
    return await s3.putObject(params).promise();
  }
}

export class CloudWatchEvents {
  static async invokeLambda(lambda, event, context?) {
    return await lambda.handler(
      event,
      context || {
        awsRequestId: Utils.newID(),
        functionName: packageJSON.name,
        invokedFunctionArn: "x:y:z:bruce:563373298995",
        getRemainingTimeInMillis: () => {
          return 300000;
        },
      },
    );
  }
}

export class ReceiptHelper {
  static async queueUpReceiptImage(ctx: IContext, callApi: IApiCaller) {
    //Load the image from the file system.
    const fileName = "testReceipt.jpg";
    const buffer = fs.readFileSync(`${__dirname}/${fileName}`);

    //Get the upload URI...
    const bucket = SpenderAgentUtils.getBucketName(ctx);
    const key = `${ctx.user.orgID}/${ctx.user.ID}/unexpensed/${fileName}`;
    const imageURI = S3.getSignedURI({ Bucket: bucket, Key: key });

    //Upload the image...
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    //Now call the spender agent service.
    const request = {
      httpMethod: "POST",
      url: "/v3.0/spend-data",
      body: {
        isSplit: false,
        //metadata: "test metadata",
        metadata: {
          attendees: [],
          businessPurpose: "My business purpose",
        },
        URIs: [imageURI],
      },
    };

    const response = await callApi<{ ID: string }>(request);

    expect(response.statusCode).to.equal(200);
    expect(response.body?.ID).to.exist;

    return response.body?.ID;
  }
}
