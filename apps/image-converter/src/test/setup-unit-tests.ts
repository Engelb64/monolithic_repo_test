import type { SNSEvent } from "aws-lambda";
import { beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { ORIGINAL_IMAGE_PREFIX } from "@core/center-sdk";
import { Utils, type IDependencies } from "@core/common";
import { Mocks, testLog, type BaseAPITestContext } from "@core/test-utils";

import packageJSON from "../../package.json";
import { SNSService } from "../snsService";

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<BaseAPITestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<BaseAPITestContext>;

export enum ImageType {
  PDF = "pdf",
  JPG = "jpg",
}

export const receiptsBucket = `UNIT-TEST-RECEIPTS-BUCKET-${Utils.newID()}`;

export function getTestReceiptKey(imageType: ImageType) {
  const prefix = `${Utils.newID()}/5bac23d13e040e3b7ad25c9e/unexpensed/`;
  return {
    prefix: `${ORIGINAL_IMAGE_PREFIX}${prefix}`,
    key: `${ORIGINAL_IMAGE_PREFIX}${prefix}testImage.${imageType}`,
    thumbPrefix: prefix,
  };
}

export async function getListOfItemsFromMockS3(params) {
  const s3 = new Mocks.S3({ region: "us-west-2" });
  return new Promise((resolve, reject) => {
    s3.listObjects(params, (err, response) => {
      if (err) return reject(err);

      return resolve(response);
    });
  });
}

export async function deleteFromMockS3(params) {
  const s3 = new Mocks.S3({ region: "us-west-2" });
  return new Promise<unknown>((resolve, reject) => {
    s3.putObject(params, (err) => {
      if (err) return reject(err);

      // Make sure it was added to the bucket properly.
      s3.deleteObject({ Bucket: params.Bucket, Key: params.Key }, (err2, response) => {
        if (err2) reject(err2);
        return resolve(response);
      });
    });
  });
}

export async function uploadToMockS3(params) {
  const s3 = new Mocks.S3({ region: "us-west-2" });
  return new Promise<unknown>((resolve, reject) => {
    s3.putObject(params, (err) => {
      if (err) return reject(err);

      // Make sure it was added to the bucket properly.
      void s3.getObject({ Bucket: params.Bucket, Key: params.Key }, (err2, response) => {
        if (err2) reject(err2);
        return resolve(response);
      });
    });
  });
}

export function createS3PutObjectEvent(key: string) {
  return JSON.stringify({
    Records: [
      {
        eventVersion: "2.1",
        eventSource: "aws:s3",
        awsRegion: "us-west-2",
        eventTime: "2019-05-11T02:54:23.276Z",
        eventName: "ObjectCreated:Put",
        userIdentity: { principalId: "AWS:AIDAJDJUBIM7SA3NC2D7O" },
        requestParameters: { sourceIPAddress: "65.126.76.50" },
        responseElements: {
          "x-amz-request-id": "F3897B7BFFA36213",
          "x-amz-id-2":
            "WRECxPgF3U1yG2wRDmvcecVadoPv1DpJUe1PA0+Z2eypuI6yTlv2r7u75N5SyCHGmf/5CqCTA/4=",
        },
        s3: {
          s3SchemaVersion: "1.0",
          configurationId: "8cc2067f-2a31-4dd8-b003-e0cb0cdc7213",
          bucket: {
            name: receiptsBucket,
            ownerIdentity: { principalId: "A1NB4B2VK1U524" },
            arn: `arn:aws:s3:::${receiptsBucket}`,
          },
          object: {
            key,
            size: 219618,
            eTag: "34f68a4081010ac461d6102972c74e43",
            sequencer: "005CD6395F31D96E41",
          },
        },
      },
    ],
  });
}

export class SNS {
  static async sendMessage(_api, message, topicArn?) {
    const event = {
      Records: [{ EventSource: "aws:sns", Sns: { TopicArn: topicArn, Message: message } }],
    } as SNSEvent;
    const lambdaContext = Mocks.LambdaContext;

    const snsService = getSNSService();
    await snsService.invoke(event, lambdaContext);
  }
}

export class EventBus {
  static async receiveDeleteObjectEvent(api, imageKey: string) {
    const s3PutObjectEvent = createS3PutObjectEvent(imageKey);
    const topicArn = "eventbus-receipt-remove";
    await SNS.sendMessage(api, s3PutObjectEvent, topicArn);
  }

  static async receivePutObjectEvent(api, imageKey: string) {
    const s3PutObjectEvent = createS3PutObjectEvent(imageKey);
    const topicArn = "eventbus-receipt-add";
    await SNS.sendMessage(api, s3PutObjectEvent, topicArn);
  }

  static async receiveEvent(api) {
    const allEvents = Mocks.KeyValueStore.getInstance().data["EventStore_dev"];
    const lastEvent = allEvents.at(-1).value;
    testLog(
      `${lastEvent.entityType}.${lastEvent.eventType} event received from the event bus for ID ${lastEvent.data.ID}...`,
    );
    await SNS.sendMessage(api, lastEvent);
  }
}

export function getSNSService() {
  const dependencies: IDependencies = {
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS: Mocks.SNS,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SQS: Mocks.SQS,
  };

  return new SNSService(packageJSON, dependencies);
}
