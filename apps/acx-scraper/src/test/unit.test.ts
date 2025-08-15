import type { SQS } from "aws-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { IOrganization } from "@core/center-sdk";
import { FeatureTogglesV2, type IContext, type IDependencies } from "@core/common";
import { Mocks } from "@core/test-utils";
import { createMockSNS, SNS } from "@core/test-utils/src/Mocks/SNS";

import { Service } from "../service";

const getAC29: () => string =
  // eslint-disable-next-line no-restricted-syntax
  () => `1000000000000AG847CENTER ID CORP                210301210301      AC30
10014013261MAG625         AG847         CG2C5         DC8408400100000000Y210219235959210220025131000000000000000Y210301210301F10510773000031698        082698              F00000009595000000000000000N556305XXXXXX5871MC901               04C87RSPJS000000000051NNN11110010010100000000000000000000000000000000 N                000000000000000000000000000000000 0000000  N                                                             000000000000000000  UNK000000000000000000A299V39Z2G9       CG2C5
2001401326100000000009595000                                                                                                                                                                                                                                                                                                                                                                                                                                                                          CG2C5
10024013261300033690   003286     0300001041340509079    COURTYARD BY MARRIOTT         1500 WASHINGTON AVENUE                                                          MINNEAPOLIS    55454-0000MN           840MC901                                                                                                                                                                                                          592883901526181              0000 +000.000000+000.000000               CG2C5
10034013261ENIK            SINGH               299V39Z2G9                                000   N          299V39Z2G9       1                                                                                           0000DEV:59823D01E583667BCFB51C2A                                                                   299V39Z2G9                                                                                                                                                                  CG2C5
10044013261855 106TH AVE NE, #200                                                          BELLEVUE                      WA 98004-0000USA                                                                                                                                                                CENTER                        NIK SINGH                                                                                                                                                      CG2C5
10054013261CENTER ID CORP                CENTER ID CORP                CENTER                                                                                                                                                                                                                                                                                                                                                                                                                         CG2C5
10064013261DSF999            OTHER MISCELLANEOUS TRANS          0000010000000009595000000009595 000000000                00000000000000                        00000000000000                        00000000000000                        00000000000000                        00000000000000                        0000959500000000009595P00000000000000000000000000000000000000000000000000000000001                           00000000000000                                       000000000   0CG2C5
3006401326100001000000000000                                                                                                                                                                                                                                                                                                                                                                                                                                                                          CG2C5
10094013261DC6123334646     210219210219050010    6123334646      0000000000000000000000000000000000  000000000000000000000000000000000000000000000000000000000000   000000000                00000000000000                        00000000000000                        00000000000000                       00000000000000000000000000 D                      001000000000000000000000000000000000000000000000000000000000000000000000000000000000000N                                             CG2C5
10014013260MAG625         AG847         CG2C5         DC8408400100000000Y210218235959210220025124000000000000000Y210301210301F10510773000031135        965835              F00000006640000000000000000N556305XXXXXX5871MC901               04C87RM7HW000000000051NNN11110010000100010010000000000000000000000000 N                000000000000000000000000000000000 0000000  N                                                             000000000000000000  UNK000000000000000000A299V39Z2G9       CG2C5
2001401326000000000006640000                                                                                                                                                                                                                                                                                                                                                                                                                                                                          CG2C5
10024013260300053000   006623     00023526379499402304470UNITED                        600 JEFFERSON ST                                                                800-932-2732   77002-0000TX           840MC901                                                                                                                                                                                                          210938000015342              0000 +040.635513-111.806499               CG2C5
10034013260ENIK            SINGH               299V39Z2G9                                000   N          299V39Z2G9       1                                                                                           0000DEV:59823D01E583667BCFB51C2A                                                                   299V39Z2G9                                                                                                                                                                  CG2C5
10044013260855 106TH AVE NE, #200                                                          BELLEVUE                      WA 98004-0000USA                                                                                                                                                                CENTER                        NIK SINGH                                                                                                                                                      CG2C5
10054013260CENTER ID CORP                CENTER ID CORP                CENTER                                                                                                                                                                                                                                                                                                                                                                                                                         CG2C5
10064013260DSFB32            AIRLINE FARE                       0000010000000006640000000006640 000000000                00000000000000                        00000000000000                        00000000000000                        00000000000000                        00000000000000                        0000664000000000006640X00000000000000000000000000000000000000000000000000000000001                           00000000000001                                       000000000   0CG2C5
3006401326000001000000000000                                                                                                                                                                                                                                                                                                                                                                                                                                                                          CG2C5
10114013260DC                 1000742099724           000000000              01675959438311   00000000000000000000000-0000                    00000-0000210218                             00000000000000                        00000000000000                        00000000000000                       0                                        01675959438311                                                                                                  000000000000     Y               CG2C5
20114013260DC                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         CG2C5
10154013260DCMURER/JENNIFER JOHNS         01675959438311 016                  21021845699150FROSCH/GANT TRAVEL MANAGE000006640000000000000000000000000                00000000000000                        00000000000000                        00000000000000                       00000000000000000000000000                                                                                     00                       000000000000                                                           CG2C5
10164013260210330UAK ORD  MSP  O                              1KAG2AK         3624 0855A0000 000000000000000000000000000000000000                                                                                                                                                                                                                                                                                                                                                                     CG2C5
9999000000000AG847CENTER ID CORP                210301210301      AC290000092000093800001889510D00000020577D`;

vi.stubEnv("CID_CONFIG_BUCKET", "config");
vi.stubEnv("TSID_ENVIRONMENT", "dev");

const FeatureTogglesStub = vi.spyOn(FeatureTogglesV2, "getForOrg");

class MockSQS {
  public static queuedMessages: any[] = [];

  sendMessage(params: SQS.Types.SendMessageRequest) {
    MockSQS.queuedMessages.push(params);
    return {
      promise: () =>
        new Promise((resolve, _reject) => {
          resolve({});
        }),
    };
  }

  public static reset(): void {
    MockSQS.queuedMessages = [];
  }
}

class MockServiceRequest extends Mocks.ServiceRequest {
  // @ts-expect-error TS2366
  send(done: (err: any, data?: IOrganization) => void): Promise<IOrganization> {
    const promise = new Promise<IOrganization>((resolve, reject) => {
      switch (this.resourcePath) {
        case "/v3.0/search/{accountCode}/private":
          return resolve({
            ID: "MOCK_ORG",
            name: "Ralph's Mock Org",
            cardPrograms: [],
            currencyCode: "USD",
            fiscalYearStartDate: "01-01-2021",
            kycAMLComplete: true,
            // @ts-expect-error TS2322
            shippingAddress: null,
            createdOn: "01-01-2021",
            timeZone: "PST",
          });
        default:
          return reject(`NotImplementedException: ${this.resourcePath}`);
      }
    });
    if (done) {
      promise.then((org: IOrganization) => done(null, org)).catch((ex: any) => done(ex));
    } else {
      return promise;
    }
  }
}

describe("ACxScraper Tests", function () {
  afterEach(() => {
    vi.resetAllMocks();
    MockSQS.reset();
  });

  it("Should parse a basic ACx file", async function () {
    const params: IDependencies = {
      LambdaServiceRequest: MockServiceRequest,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SQS: MockSQS,
    };
    // We only need params for this test (for SNS message lookup)
    const ctx = { params } as IContext;
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    params.SNS = createMockSNS(ctx);
    const service = Service.getInstance(params);
    const s3 = new Mocks.S3(params);
    await s3
      .putObject({
        Bucket: "statements",
        Key: "ac29/MOCK.MOCK.AC00029.03232003.12345678",
        Body: getAC29(),
      })
      .promise();

    FeatureTogglesStub.mockResolvedValue(["expense.level2.forex", "expense.level2.travel"]);

    await service.invoke(
      {
        Records: [
          {
            eventName: "ObjectCreated:Put",
            s3: {
              bucket: {
                name: "statements",
              },
              object: {
                key: "ac29/MOCK.MOCK.AC00029.03232003.12345678",
              },
            },
          },
        ],
      },
      {
        invokedFunctionArn: "",
      },
    );
    let message;

    const sqsMessages = MockSQS.queuedMessages;
    expect(sqsMessages).toHaveLength(2);
    message = JSON.parse(sqsMessages.pop().MessageBody);
    expect(message?.body?.level2Data?.airfare).to.exist;
    message = JSON.parse(sqsMessages.pop().MessageBody);
    expect(message?.body?.level2Data?.hotel).to.exist;

    let messages = SNS.getMessages(ctx, "expense-acx-verification-dev");
    expect(messages, "expense-acx-verification-dev should have messages").toHaveLength(2);
    message = JSON.parse(messages!.pop()!.message!);
    expect(message.spend).to.equal(1910087);
    const verifyMessage = JSON.parse(messages!.pop()!.message!);
    message = verifyMessage["04C87RM7HW-965835"];
    expect(message.length).to.equal(1);
    expect(message[0]?.amountDue).to.equal(6640);
    message = verifyMessage["04C87RSPJS-82698"];
    expect(message.length).to.equal(1);
    expect(message[0]?.amountDue).to.equal(9595);

    messages = SNS.getMessages(ctx, "credit-statement-arrived-dev");
    expect(messages, "credit-statement-arrived-dev should have messages").toHaveLength(1);
    message = JSON.parse(messages!.pop()!.message!);
    expect(message?.statementType).to.equal("AC29");
    expect(message?.statementName).to.equal("MOCK.MOCK.AC00029.03232003.12345678");
  });
});
