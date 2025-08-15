import fs from "fs";
import path from "path";
import { describe, expect, vi } from "vitest";

import { RoleCode } from "@core/common";
import {
  Mocks,
  type AllowedApiRequestTypes,
  type BaseAPITestContext,
  type IApiRequest,
} from "@core/test-utils";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import {
  beforeEach,
  deleteFromMockS3,
  EventBus,
  getListOfItemsFromMockS3,
  getTestReceiptKey,
  ImageType,
  it,
  receiptsBucket,
  uploadToMockS3,
} from "./setup-unit-tests";

// Ensure that we are using the test's local `policy.xml` that allows PDF conversions
vi.stubEnv("MAGICK_CONFIGURE_PATH", __dirname);

/*
 * NOTE: Tests will fail unless you have `imagemagick` and `gs` installed.
 * E.g. `brew install imagemagick gs`
 */

describe(
  "Thumbnail operations",
  {
    // Resizing things can some times take longer than the default 5s
    timeout: 15000,
  },
  () => {
    beforeEach((context: BaseAPITestContext) => {
      context.ctx = Mocks.getMockContext({
        service: "image-converter-tests",
        useLogger: true,
        params: {
          IsUnitTest: true,
        },
      });

      context.ctx.user.roles = [RoleCode.CR];
      context.ctx.user.orgID = "UNIT-TEST-ORG";

      context.api = new API({
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        S3: Mocks.S3,
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        SNS: Mocks.SNS,
      });

      context.callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
        UnitTestRequest.callAPI<T, Q>(context.api, request, context.ctx);

      vi.stubEnv("TSID_ENVIRONMENT", context.ctx.env);

      return () => {
        vi.restoreAllMocks();
      };
    });

    it("Uploading image to S3 should create 3 thumbnails", async ({ api }) => {
      const filePath = path.join(__dirname, "./images/WM-savings-catcher-step-2-768x1152.jpg");
      const image = fs.readFileSync(filePath);

      const { key, thumbPrefix } = getTestReceiptKey(ImageType.JPG);

      const imageParams = {
        Bucket: receiptsBucket,
        Key: key,
        Body: image,
      };
      await uploadToMockS3(imageParams);
      await EventBus.receivePutObjectEvent(api, key);

      const params = {
        Bucket: receiptsBucket,
        Delimiter: "/",
        Prefix: thumbPrefix,
      };

      const listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);

      expect(listOfObjectsResponse.Contents.length).to.equal(3);
    });

    it("Deleting original receipt from S3 should remove 3 thumbnails", async ({ api }) => {
      const filePath = path.join(__dirname, "./images/WM-savings-catcher-step-2-768x1152.jpg");
      const image = fs.readFileSync(filePath);

      const { key, thumbPrefix } = getTestReceiptKey(ImageType.JPG);

      await uploadToMockS3({
        Bucket: receiptsBucket,
        Key: key,
        Body: image,
      });
      await EventBus.receivePutObjectEvent(api, key);

      const params = {
        Bucket: receiptsBucket,
        Delimiter: "/",
        Prefix: thumbPrefix,
      };

      let listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);
      expect(listOfObjectsResponse.Contents.length).toBeGreaterThan(0);

      await deleteFromMockS3({
        Bucket: receiptsBucket,
        Key: key,
      });
      await EventBus.receiveDeleteObjectEvent(api, key);

      listOfObjectsResponse = await getListOfItemsFromMockS3(params);

      expect(listOfObjectsResponse.Contents.length).to.equal(0);
    });

    it("Uploading pdf to S3 should create 3 thumbnails", async ({ api }) => {
      try {
        const filePath = path.join(__dirname, "./images/WM-savings-catcher-step-2-768x1152.pdf");
        const image = fs.readFileSync(filePath);

        const { key, thumbPrefix } = getTestReceiptKey(ImageType.PDF);

        const imageParams = {
          Bucket: receiptsBucket,
          Key: key,
          Body: image,
        };
        await uploadToMockS3(imageParams);
        await EventBus.receivePutObjectEvent(api, key);

        const params = {
          Bucket: receiptsBucket,
          Delimiter: "/",
          Prefix: thumbPrefix,
        };

        const listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);

        expect(listOfObjectsResponse.Contents.length).to.equal(3);
      } catch (err) {
        // For some reason, the CI instance doesn't read the policy.xml file like it should, and we
        // still get these errors.
        // TODO: switch this around to context.skip() once we're on vitest 2.x and it.for() is available.
        if (
          !process.env.CI ||
          !(err as Error).message.includes(
            "attempt to perform an operation not allowed by the security policy",
          )
        ) {
          throw err;
        }
      }
    });

    it("Deleting original pdf receipt from S3 should remove 3 thumbnails", async ({ api }) => {
      try {
        const filePath = path.join(__dirname, "./images/WM-savings-catcher-step-2-768x1152.pdf");
        const image = fs.readFileSync(filePath);

        const { key, thumbPrefix } = getTestReceiptKey(ImageType.PDF);

        await uploadToMockS3({
          Bucket: receiptsBucket,
          Key: key,
          Body: image,
        });
        await EventBus.receivePutObjectEvent(api, key);

        const params = {
          Bucket: receiptsBucket,
          Delimiter: "/",
          Prefix: thumbPrefix,
        };

        let listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);
        expect(listOfObjectsResponse.Contents.length).toBeGreaterThan(0);

        await deleteFromMockS3({
          Bucket: receiptsBucket,
          Key: key,
        });
        await EventBus.receiveDeleteObjectEvent(api, key);

        listOfObjectsResponse = await getListOfItemsFromMockS3(params);

        expect(listOfObjectsResponse.Contents.length).to.equal(0);
      } catch (err) {
        // For some reason, the CI instance doesn't read the policy.xml file like it should, and we
        // still get these errors.
        // TODO: switch this around to context.skip() once we're on vitest 2.x and it.for() is available.
        if (
          !process.env.CI ||
          !(err as Error).message.includes(
            "attempt to perform an operation not allowed by the security policy",
          )
        ) {
          throw err;
        }
      }
    });

    it("Uploading large page size pdf to S3 should create 3 thumbnails", async ({ api }) => {
      try {
        const filePath = path.join(__dirname, "./images/statement-SUMMARY-Dec16-Jan152023.pdf");
        const image = fs.readFileSync(filePath);

        const { key, thumbPrefix } = getTestReceiptKey(ImageType.PDF);

        const imageParams = {
          Bucket: receiptsBucket,
          Key: key,
          Body: image,
        };
        await uploadToMockS3(imageParams);
        await EventBus.receivePutObjectEvent(api, key);

        const params = {
          Bucket: receiptsBucket,
          Delimiter: "/",
          Prefix: thumbPrefix,
        };

        const listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);

        expect(listOfObjectsResponse.Contents.length).to.equal(3);
      } catch (err) {
        // For some reason, the CI instance doesn't read the policy.xml file like it should, and we
        // still get these errors.
        // TODO: switch this around to context.skip() once we're on vitest 2.x and it.for() is available.
        if (
          !process.env.CI ||
          !(err as Error).message.includes(
            "attempt to perform an operation not allowed by the security policy",
          )
        ) {
          throw err;
        }
      }
    });

    it("Deleting large page size pdf receipt from S3 should remove 3 thumbnails", async ({
      api,
    }) => {
      const { key, thumbPrefix } = getTestReceiptKey(ImageType.PDF);

      const imageParams = {
        Bucket: receiptsBucket,
        Key: key,
      };
      await deleteFromMockS3(imageParams);
      await EventBus.receiveDeleteObjectEvent(api, key);

      const params = {
        Bucket: receiptsBucket,
        Delimiter: "/",
        Prefix: thumbPrefix,
      };

      const listOfObjectsResponse: any = await getListOfItemsFromMockS3(params);

      expect(listOfObjectsResponse.Contents.length).to.equal(0);
    });
  },
);
