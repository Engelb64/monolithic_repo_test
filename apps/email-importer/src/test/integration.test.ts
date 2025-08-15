import { createReadStream } from "fs";
import { pipeline } from "stream";
import { S3 } from "aws-sdk";
import { Duration } from "luxon";
import { afterAll, assert, describe, expect, it } from "vitest";

import { ORIGINAL_IMAGE_PREFIX } from "@core/center-sdk";
import { S3UtilsV2, Services, Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

const ctx = Mocks.getMockContext({
  service: "test-email-importer",
  params: {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    IsIntegrationTest: true,
  },
  overrideEnv: "stage",
  useLogger: true,
});

const s3 = new S3({ region: "us-west-2" });
const s3u = new S3UtilsV2(ctx);
const bucket = "cid-all-expense-emails-0c889f38-b921-4641-b5c6-1c1c83cbc228";
const receiptsBucket = "cid-stage-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e";
const emlsToCleanup: string[] = [];
// users for email 'email-importer.test@belka.domain' - it has multiEntity
const users = [
  {
    userID: "655227625dfe548fab959faf",
    orgID: "a3bc54de-95d6-4a43-bb01-3420d0e75fff",
  },
  {
    userID: "631af45c2a821a45377dde51",
    orgID: "e59a5cfd-3ac4-4737-8a0f-90554b4fced9",
  },
];
const getOriginalPath = ({ userID, orgID }) =>
  `${ORIGINAL_IMAGE_PREFIX}${orgID}/${userID}/unexpensed/`;

async function cleanUp() {
  const receipts: S3.ObjectIdentifierList = [];

  if (emlsToCleanup.length) {
    const emls: S3.ObjectIdentifierList = [];
    for (const name of emlsToCleanup) {
      emls.push({ Key: `test/${name}.eml` }, { Key: `test/processed/${name}.eml` });
    }

    await s3
      .deleteObjects({
        Bucket: bucket,
        Delete: {
          Objects: emls,
        },
      })
      .promise();
  }

  for (const user of users) {
    const data = await s3u.getListObject(receiptsBucket, getOriginalPath(user), "/");
    // @ts-expect-error TS18048
    data.Contents.forEach((item) => receipts.push({ Key: item.Key }));
  }

  if (!receipts.length) return;
  await s3
    .deleteObjects({
      Bucket: receiptsBucket,
      Delete: {
        Objects: receipts,
      },
    })
    .promise();
}

// TODO: update the copy in `cid-test-utils` to accept option retry count and use that one
async function apiCallWithTestAndRetry(
  checkResponse: () => Promise<boolean>,
  maxRetry = 3,
  defaultWaitTime = 1000,
): Promise<boolean> {
  let isAsExpected = false;

  const startTime = Date.now();
  for (let retryCount = 0; retryCount < maxRetry; retryCount++) {
    isAsExpected = await checkResponse();

    if (isAsExpected) break;
    else {
      const delay = retryCount + 1;
      const jitter = Math.random() * 1.9 + 0.1;
      const waitTime = (delay + jitter) * defaultWaitTime;
      console.log(`retry ${retryCount} wait ${waitTime}`);
      await Utils.wait(waitTime);
    }
  }

  if (!isAsExpected) {
    const ms = Duration.fromMillis(Date.now() - startTime);
    throw new Error(`Giving up on calling endpoint after ${ms} ms`);
  }

  return isAsExpected;
}

async function uploadEmail(name: string) {
  emlsToCleanup.push(name);

  const { stream: s3TargetStream, promise } = s3u.uploadStream(
    bucket,
    `test/${name}.eml`,
    "application/octet-stream",
  );

  pipeline(createReadStream(`${__dirname}/${name}.eml`), s3TargetStream, (err) => {
    if (err) {
      console.error("Pipeline failed", err);
      assert(!err);
    } else {
      console.log(
        `uploaded ${__dirname}/${name}.eml} to {test/processed/${name}.eml} in bucket ${bucket}`,
      );
    }
  });

  await promise;

  // verify email file was processed
  const isEmailProcessed = await apiCallWithTestAndRetry(
    async () => await s3u.fileExists(bucket, `test/processed/${name}.eml`),
    3,
    5000,
  );

  expect(isEmailProcessed).to.equal(true, "email file was not processed");
}

describe("Email-importer Integration Tests", { timeout: 300_000, retry: 3 }, () => {
  afterAll(async () => {
    await cleanUp();
  });

  // TODO this is failing. Needs to be looked at.
  it("should parse eml and extract image (1 image attached)", { skip: true }, async () => {
    const name = "10-dollar-receipt";
    await uploadEmail(name);

    let isImageExtracted = false;
    for (const user of users) {
      isImageExtracted = await s3u.fileExists(
        receiptsBucket,
        `${getOriginalPath(user)}${name}.eml-receipt.jpg`,
      );
      if (isImageExtracted) break;
    }
    expect(isImageExtracted).to.equal(true, "image file was not extracted");
  });

  // TODO this is failing. Needs to be looked at.
  it(
    "should parse eml and extract pdf from html (ignore inline images)",
    { skip: true },
    async () => {
      const name = "inline-images";
      await uploadEmail(name);
      // because of 2 tests, sometimes lambda triggering happens slowly
      await Utils.wait(5000);

      let isPdfExtracted = false;
      for (const user of users) {
        const originalPath = getOriginalPath(user);
        const data = await s3u.getListObject(receiptsBucket, originalPath, "/");
        // @ts-expect-error TS18048
        const files = data.Contents.map((item) => item.Key);
        isPdfExtracted = files.some(
          // @ts-expect-error TS18048
          (file) => file.startsWith(`${originalPath}${name}.eml`) && file.endsWith(".pdf"),
        );
        if (isPdfExtracted) break;
      }
      expect(isPdfExtracted).to.equal(true, "pdf file was not extracted");
    },
  );
});
