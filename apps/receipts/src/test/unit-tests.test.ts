import { promisify } from "util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ORIGINAL_IMAGE_PREFIX, ThumbnailSize } from "@core/center-sdk";
import { ApiResponse, RoleCode, Utils } from "@core/common";
import {
  airfareMultiReceiptDataMock,
  airfareReceiptDataMock,
  forexReceiptDataMock,
  fuelReceiptDataMock,
  generalReceiptDataMock,
  rentalReceiptDataMock,
} from "@core/fake-data";
import { generalReceiptDataMock2 } from "@core/fake-data/src/ReceiptMocks";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  type AllowedApiRequestTypes,
  type IApiRequest,
} from "@core/test-utils";

import { API } from "../api";
import { ReceiptGenerator } from "../ReceiptGenerator";
import { Service } from "../Service";
import OpenAPI from "../swagger.json";
import { ThumbnailSizeDetails, type IImageInfo } from "../types";

const { UnitTestRequest, S3, ServiceRequest } = Mocks;

vi.stubEnv("RECEIPTS_BUCKET", "MockReceiptBucket");
vi.stubEnv("MAP_SCREENSHOTS_BUCKET", "MockMapScreenshotsBucket");

const imageInfos: IImageInfo[] = [
  {
    URI: "test1",
    fileID: `${ORIGINAL_IMAGE_PREFIX}cfb4afbc/123/expensed/18e17d9b/05842172-99fc-420b-a863-7ff65e0c5a4a.png`,
    type: "image/png",
  },
  {
    URI: "test2",
    fileID: `${ORIGINAL_IMAGE_PREFIX}cfb4afbc/123/expensed/18e17d9b/smart-receipt-18e17d9b.png`,
    type: "image/png",
  },
  {
    URI: "test3",
    fileID: `${ORIGINAL_IMAGE_PREFIX}cfb4afbc/123/expensed/18e17d9b/7ff65e0c5a4a.png`,
    type: "image/png",
  },
];

const NON_EXISTENT_EXPENSE_ID = Utils.newID();
(S3.prototype as any).getSignedUrlPromise = S3.prototype.getSignedUrl.bind(S3.prototype);
(S3.prototype as any).copyObject = () => {
  return { promise: () => S3.prototype.getSignedUrl.bind(S3.prototype) };
};
(S3.prototype as any).deleteObject = (params, done?: any) => {
  if (!done) return { promise: () => promisify(S3.prototype.deleteObject.bind(S3.prototype)) };
};

class MockServiceRequest extends ServiceRequest {
  send() {
    switch (this.resourcePath) {
      case "/v3.0/{userID}/private":
        if (ctx.env === "dev") {
          return Promise.resolve(ctx.user);
        }
        return Promise.reject(ApiResponse.notFound());
      case "/v3.0/{expenseID}/private":
        if (this.pathParams.expenseID === NON_EXISTENT_EXPENSE_ID) {
          return Promise.reject(ApiResponse.notFound());
        }
        return Promise.resolve({ ID: this.pathParams.expenseID, userID: Utils.newID() });
    }
    return Promise.reject(new Error("Mock API not implemented for " + this.resourcePath + "."));
  }
}
const ctx = Mocks.getMockContext({
  service: "receipts-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    dbClient: new LocalDynamoDBHelper("receipts").DBClientFactory(),
    eventStore: new Mocks.MockEventStoreV1("expense", "ID"),
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3,
    OpenAPI,
  },
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});
Expect.exists(ctx.params);
const api = new API(ctx.params);
vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

const callAPI = async <T = any, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
  UnitTestRequest.callAPI<T, Q>(api, request, ctx);

const expenseID = Utils.newID();
const fileID = `${Utils.newID()}.jpg`;

describe("Unattached Receipt Image Management", () => {
  describe("GET /receipts/v3.0/uploaduri?contenttype=image/jpeg", () => {
    it("should return a signed URI that can be used to upload an unattached receipt image", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: { contenttype: "image/jpeg" },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });
  });

  describe("GET /receipts/v3.0/uploaduri?contenttype=image/jpeg&fileid=xxx", () => {
    it("should return a signed URI that can be used to upload an unattached receipt image with correct filename", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: {
          contenttype: "image/jpeg",
          fileid: "10%ugly file.jpg",
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });

    it("should return 200 if filename has illegal characters", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: {
          contenttype: "image/jpeg",
          fileid: "👍 perfectly fine jpeg.jpg",
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.include(encodeURIComponent("👍"));
      expect(response.body.URI).to.exist;
    });
  });

  describe(`GET /receipts/v3.0/deletionuri?fileid=${fileID}`, () => {
    it("should return a signed URI that can be used to delete an unattached receipt image", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/deletionuri",
        queryParams: { fileid: "Some ID" },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });
  });
});

describe("Swap Receipt Image Management", () => {
  describe("POST /receipts/v3.0/swap", () => {
    it("should return a signed URI like targetPath after image swap", async () => {
      const path = `${ORIGINAL_IMAGE_PREFIX}${ctx.user.orgID}/${ctx.user.ID}`;

      const inputPath = `${path}/unexpensed/${fileID}`;
      const targetPath = `${path}/expensed/${expenseID}/${fileID}`;

      const request = {
        httpMethod: "POST",
        url: "/v3.0/swap",
        body: {
          contentType: "image/jpeg",
          fileID,
          inputPath,
          targetPath,
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });
  });
});

describe("getUserIDParam", () => {
  const backupRoles = ctx.user.roles;
  const otherUserID = "blah-blah-blah";

  it("should use it's own userID", () => {
    const request = {
      queryParams: {
        userid: ctx.user.ID,
      },
    };

    // @ts-expect-error TS2341 bypass private
    const userID = API.getUserIDParam(ctx, request);

    expect(userID).to.equal(ctx.user.ID);
  });

  it("should return no ID when user has wrong role", () => {
    const request = {
      queryParams: {
        userid: otherUserID,
      },
    };

    ctx.user.roles = [RoleCode.SP];

    // @ts-expect-error TS2341 bypass private
    const userID = API.getUserIDParam(ctx, request);

    expect(userID).to.be.null;
  });

  it("should return ID when user is CR", () => {
    const request = {
      queryParams: {
        userid: otherUserID,
      },
    };

    ctx.user.roles = [RoleCode.CR];

    // @ts-expect-error TS2341 bypass private
    const userID = API.getUserIDParam(ctx, request);

    expect(userID).to.equal(otherUserID);
  });

  it("should return ID when user is FM", () => {
    const request = {
      queryParams: {
        userid: otherUserID,
      },
    };

    ctx.user.roles = [RoleCode.FM];

    // @ts-expect-error TS2341 bypass private
    const userID = API.getUserIDParam(ctx, request);

    expect(userID).to.equal(otherUserID);
  });

  it("should return ID when user is EA", () => {
    const request = {
      queryParams: {
        userid: otherUserID,
      },
    };

    ctx.user.roles = [RoleCode.EA];

    // @ts-expect-error TS2341 bypass private
    const userID = API.getUserIDParam(ctx, request);

    expect(userID).to.equal(otherUserID);
  });

  // set roles back
  ctx.user.roles = backupRoles;
});

describe("Attached Receipt Image Management", () => {
  describe(`GET /receipts/v3.0/uploaduri?expenseid=${expenseID}&contenttype=image/jpeg`, () => {
    it("should fail when the expense doesn't exist", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: {
          contenttype: "image/jpeg",
          expenseid: NON_EXISTENT_EXPENSE_ID,
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should return a signed URI that can be used to upload an image that gets attached to an expense", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: { contenttype: "image/jpeg", expenseid: Utils.newID() },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });

    it("should return a signed URI that can be used to upload an image that gets attached to an expense when delegateof = user", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: {
          contenttype: "image/jpeg",
          expenseid: Utils.newID(),
          delegateof: ctx.user.ID,
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });
  });

  describe(`GET /receipts/v3.0/deletionuri?expenseid=${expenseID}&fileid=${fileID}`, () => {
    it("should fail when the expense doesn't exist", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/deletionuri",
        queryParams: { fileid: "Some ID", expenseid: NON_EXISTENT_EXPENSE_ID },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should return a signed URI that can be used to delete a receipt image attached to an expense", async () => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/deletionuri",
        queryParams: { fileid: "Some ID", expenseid: Utils.newID() },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });
  });
});

describe("Service.hasIllegalCharacters tests", () => {
  it("should return false for good filenames", () => {
    const goodNames = [
      "Screenshot 2022-01-27 at 11.23.25.jpg",
      "%uD83D%uDC4D-escaped-name.pdf",
      'test`some"allowed_chars.txt',
      "@more&more*chars!#<would that work>?.ext",
      "A _ .lfl",
    ];

    goodNames.forEach((name) => {
      expect(Service.hasIllegalCharacters(name)).to.equal(false);
    });
  });

  it("should true for bad filenames", () => {
    const badNames = [
      "👍 perfectly fine name.jpg",
      "less fine name¢.pdf",
      "®¨®.wtf",
      "Рахунок за їжу.txt",
      "schöner dateiname.der",
      "Яestaurant Яeceipt.txt",
    ];

    badNames.forEach((name) => {
      expect(Service.hasIllegalCharacters(name)).to.equal(true);
    });
  });
});

describe("Service.transformReceiptInfoToThumbnailURI", () => {
  const stub = {
    fileID: "testid",
    URI: "testuri",
    lowResThumbURI: "test",
    hdResThumbURI: "test",
  };

  it("should return the thumbnail of the most recent receipt with available thumbnail", () => {
    const input: IImageInfo[] = [
      {
        ...stub,
        type: "image/png",
        uploadDate: new Date("2022-02-02"),
        medResThumbURI: "uri1",
      },
      {
        ...stub,
        type: "image/png",
        uploadDate: new Date("2022-02-03"),
        medResThumbURI: "uri2",
      },
      {
        ...stub,
        type: "application/pdf",
        uploadDate: new Date("2022-02-04"),
      },
    ];

    expect(input[0]?.uploadDate).to.exist;
    expect(input[1]?.uploadDate).to.exist;
    expect(input[1]!.uploadDate!.getTime()).toBeGreaterThan(input[0]!.uploadDate!.getTime());

    expect(
      Service.transformReceiptInfoToThumbnailURI({
        receiptInfo: input,
        thumbnailSize: ThumbnailSizeDetails.med,
      }),
    ).to.equal("uri2");
  });

  it("should return null if there are no available thumbnail info", () => {
    const input1: IImageInfo[] = [
      {
        ...stub,
        type: "application/pdf",
        uploadDate: new Date("2022-02-02"),
      },
    ];

    expect(input1[0]?.lowResThumbURI).to.exist;
    expect(input1[0]?.medResThumbURI).to.not.exist;
    expect(input1[0]?.hdResThumbURI).to.exist;

    const input3: IImageInfo[] = [];

    expect(
      Service.transformReceiptInfoToThumbnailURI({
        receiptInfo: input1,
        thumbnailSize: ThumbnailSizeDetails.med,
      }),
    ).to.be.null;
    expect(
      Service.transformReceiptInfoToThumbnailURI({
        receiptInfo: input3,
        thumbnailSize: ThumbnailSizeDetails.med,
      }),
    ).to.be.null;
  });
});

describe("POST /v3.0/thumbnails", () => {
  beforeAll(() => {
    // @ts-expect-error TS2345 mock private method
    vi.spyOn(Service, "getImageS3Keys").mockImplementation((_requestCtx, { prefix }) => {
      return Promise.resolve([prefix]);
    });
    // @ts-expect-error TS2345 mock private method
    vi.spyOn(Service, "getMetadata").mockResolvedValue({ ContentLength: 1 });

    // @ts-expect-error TS2345 mock private method
    vi.spyOn(Service, "getSignedURI").mockImplementation((_requestCtx, { key }) => {
      return Promise.resolve(key);
    });
    // @ts-expect-error TS2345 mock private method
    vi.spyOn(Service, "getThumbnailFromS3").mockResolvedValue(
      "data:image/png;base64, FAKE IMAGE DATA",
    );
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });
  it("should return the thumbnails as object, not legacy array format", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, userID: ctx.user.ID }] },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]:
          Service.removeOriginalPrefix(
            Service.getFilePrefix(ctx.user.orgID, ctx.user.ID, expenseID),
          ) + `-+-*+${ThumbnailSize.med}.png`,
      }),
    );
  });

  it("should return the thumbnails in new format, ANDROID client", async () => {
    const expectedThumbnailPath =
      Service.removeOriginalPrefix(Service.getFilePrefix(ctx.user.orgID, ctx.user.ID, expenseID)) +
      `-+-*+${ThumbnailSize.med}.png`;

    let request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, userID: ctx.user.ID }] },
      headers: { "User-Agent": "CenterCard/3.1.607.0 Android/12" },
    };
    let response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]: expectedThumbnailPath,
      }),
    );

    request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, userID: ctx.user.ID }] },
      headers: { "User-Agent": "CenterCard/3.1.607.0 Android/1" },
    };
    response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]: expectedThumbnailPath,
      }),
    );
  });

  it("should return the thumbnails in new format, iOS client", async () => {
    const expectedThumbnailPath =
      Service.removeOriginalPrefix(Service.getFilePrefix(ctx.user.orgID, ctx.user.ID, expenseID)) +
      `-+-*+${ThumbnailSize.med}.png`;

    let request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, userID: ctx.user.ID }] },
      headers: { "User-Agent": "CIDSpendEureka/3.20 iOS/15.5.0" },
    };
    let response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]: expectedThumbnailPath,
      }),
    );

    request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, userID: ctx.user.ID }] },
      headers: { "User-Agent": "CIDSpendEureka/3.17.2-RC-1 iOS/15.5.0" },
    };
    response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]: expectedThumbnailPath,
      }),
    );
  });

  it("should allow requesting thumbnails as data", async () => {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/thumbnails",
      body: { expenses: [{ expenseID, getThumbnailAsData: true, userID: ctx.user.ID }] },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        [expenseID]: "data:image/png;base64, FAKE IMAGE DATA",
      }),
    );
  });
});

describe("Receipt Generation", () => {
  it("should generate General Receipt HTML string", () => {
    const generalReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, generalReceiptDataMock);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.merchantData?.name);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.location);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.internalTransactionNumber);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.last4);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.firstName);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.currencyCode);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.receiptData?.totalTaxAmount);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.receiptData?.totalAmount);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.receiptData?.subTotal);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock.merchantData?.addressLine1);

    for (const item of generalReceiptDataMock.receiptData?.items || []) {
      expect(generalReceiptHtml).to.contain(item.description);
      expect(generalReceiptHtml).to.contain(item.quantity);
      expect(generalReceiptHtml).to.contain(item.price);
      expect(generalReceiptHtml).to.contain(item.totalAmount);
    }
  });

  it("should generate Fuel Receipt HTML string", () => {
    const fuelReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, fuelReceiptDataMock);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.merchantData?.name);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.merchantData?.location);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.internalTransactionNumber);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.last4);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.firstName);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.currencyCode);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.receiptData?.totalTaxAmount);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.receiptData?.totalAmount);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.receiptData?.subTotal);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.fuelData?.[0]?.amount);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.fuelData?.[0]?.quantity);
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.fuelData?.[0]?.type);
    expect(fuelReceiptHtml).to.contain(
      fuelReceiptDataMock.fuelData?.[0]?.unitOfMeasure?.toUpperCase(),
    );
    expect(fuelReceiptHtml).to.contain(fuelReceiptDataMock.fuelData?.[0]?.unitPrice?.toFixed(3));
  });

  it("should generate Airfare Receipt HTML string", () => {
    const airfareReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, airfareReceiptDataMock);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.merchantData?.name);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.location);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.last4);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.firstName);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.currencyCode);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.receiptData?.totalTaxAmount);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.receiptData?.totalAmount);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.receiptData?.subTotal);
    expect(airfareReceiptHtml).to.contain(airfareReceiptDataMock.travelData?.airfare?.ticketNumber);
    expect(airfareReceiptHtml).to.contain(
      airfareReceiptDataMock.travelData?.airfare?.passengerName,
    );

    for (const leg of airfareReceiptDataMock.travelData?.airfare?.flightLegs || []) {
      expect(airfareReceiptHtml).to.contain(leg.arrivalTime);
      expect(airfareReceiptHtml).to.contain(leg.destinationAirportName);
      expect(airfareReceiptHtml).to.contain(leg.destinationAirportCode);
      expect(airfareReceiptHtml).to.contain(leg.departureTime);
      expect(airfareReceiptHtml).to.contain(leg.originAirportName);
      expect(airfareReceiptHtml).to.contain(leg.originAirportCode);
    }
  });

  it("should generate Multi Airfare Receipt HTML string", () => {
    const airfareReceiptHtml = ReceiptGenerator.generateReceiptHTML(
      ctx,
      airfareMultiReceiptDataMock,
    );
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.merchantData?.name);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.location);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.last4);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.firstName);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.currencyCode);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.receiptData?.totalTaxAmount);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.receiptData?.totalAmount);
    expect(airfareReceiptHtml).to.contain(airfareMultiReceiptDataMock.receiptData?.subTotal);
    expect(airfareReceiptHtml).to.contain(
      airfareMultiReceiptDataMock.travelData?.airfare?.passengerName,
    );
    expect(airfareReceiptHtml).to.contain(
      airfareMultiReceiptDataMock.travelData?.airfare?.ticketNumber,
    );

    for (const leg of airfareMultiReceiptDataMock.travelData?.airfare?.flightLegs || []) {
      expect(airfareReceiptHtml).to.contain(leg.destinationAirportName);
      expect(airfareReceiptHtml).to.contain(leg.destinationAirportCode);
      expect(airfareReceiptHtml).to.contain(leg.departureTime);
      expect(airfareReceiptHtml).to.contain(leg.originAirportName);
      expect(airfareReceiptHtml).to.contain(leg.originAirportCode);
    }
  });

  it("should generate Vehicle Rental Receipt HTML string", () => {
    const vehicleReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, rentalReceiptDataMock);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.merchantData?.name);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.location);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.last4);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.firstName);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.currencyCode);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.receiptData?.totalTaxAmount);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.receiptData?.totalAmount);
    expect(vehicleReceiptHtml).to.contain(rentalReceiptDataMock.receiptData?.subTotal);
    expect(vehicleReceiptHtml).to.not.contain(rentalReceiptDataMock.merchantData?.addressLine1);

    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.rentalAgreementNumber,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.rentalClassName,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.rentalLocationCity,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.rentalLocationState,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.rentalLocationCountry,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.returnCity,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.returnState,
    );
    expect(vehicleReceiptHtml).to.contain(
      rentalReceiptDataMock.travelData?.vehicleRental?.returnCountry,
    );
  });

  it("should generate Forex Receipt HTML string", () => {
    const forexReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, forexReceiptDataMock);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.merchantData?.name);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.location);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.internalTransactionNumber);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.last4);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.firstName);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.currencyCode);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.receiptData?.totalTaxAmount);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.receiptData?.totalAmount);
    expect(forexReceiptHtml).to.contain(forexReceiptDataMock.receiptData?.subTotal);
    for (const item of forexReceiptDataMock.receiptData?.items || []) {
      expect(forexReceiptHtml).to.contain(item.description);
      expect(forexReceiptHtml).to.contain(item.quantity);
      expect(forexReceiptHtml).to.contain(item.price);
      expect(forexReceiptHtml).to.contain(item.totalAmount);
    }
    expect(forexReceiptHtml).to.contain(
      `1 USD = ${forexReceiptDataMock.receiptData?.forex?.exchangeRate?.toFixed(
        5,
      )} ${forexReceiptDataMock.receiptData?.forex?.originatingCurrency?.name}`,
    );
  });

  it("should use merchant.location if location contains digits", () => {
    const generalReceiptHtml = ReceiptGenerator.generateReceiptHTML(ctx, generalReceiptDataMock2);
    expect(generalReceiptHtml).to.contain(generalReceiptDataMock2.merchantData?.name);
    expect(generalReceiptHtml).to.not.contain(generalReceiptDataMock2.location);
    expect(generalReceiptHtml).to.contain(
      generalReceiptDataMock2.merchantData?.location?.replace(/\s+/g, " "),
    );
  });
});

describe("Reordering Smart Receipts", () => {
  it("Smart receipt should be last receipt if FF enabled", () => {
    const receipts = Service.organizeSmartReceipts(imageInfos, true);
    expect(receipts[0]?.fileID).to.not.contain("smart-receipt");
    expect(receipts[1]?.fileID).to.not.contain("smart-receipt");
    expect(receipts[2]?.fileID).to.contain("smart-receipt");
  });

  it("Smart receipt should be filtered if FF disabled", () => {
    const receipts = Service.organizeSmartReceipts(imageInfos, false);
    for (const receipt of receipts) {
      expect(receipt?.fileID).to.not.contain("smart-receipt");
    }
  });
});
