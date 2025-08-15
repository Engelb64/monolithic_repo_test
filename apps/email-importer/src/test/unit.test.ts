import * as fs from "fs";
import * as AWS from "aws-sdk";
import { describe, expect, it } from "vitest";

import { UtilsService } from "@core/center-sdk";
import { RoleCode, Services, UserBase as User, Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

import packageJSON from "../../package.json";
import * as Lambda from "../lambda";
import CalendarEvent from "../lib/CalendarEvent";
import DirectoryClient from "../lib/DirectoryClient";
import EmailImporter from "../lib/EmailImporter";
import Message from "../lib/Message";
import ReceiptsClient from "../lib/ReceiptsClient";

const ctx = Mocks.getMockContext({
  service: "test-email-importer",
  params: {
    IsUnitTest: true,
  },
  useLogger: true,
});

const TEST_USER_ORG = "UNITTESTORG";

ctx.user.roles = [RoleCode.FM];
ctx.user.orgID = TEST_USER_ORG;
ctx.user = new User(ctx.user);

describe("Emailed Receipt Importer Unit Tests", () => {
  it("should remove nested quotes", () => {
    const contentTypes: { expected: string; input: string }[] = [
      { input: '"application/pdf"', expected: "application/pdf" },
      { input: "application/pdf", expected: "application/pdf" },
      { input: "'application/pdf'", expected: "application/pdf" },
    ];

    for (const contentType of contentTypes) {
      const converted = Message.unquote(contentType.input);
      expect(converted).to.equal(contentType.expected);
    }
  });

  it("should extract all attachments from an email", async () => {
    const path = `${__dirname}/EmailWithPDF.eml`;
    const buffer = fs.readFileSync(path, "utf8");

    const email = await Message.parse(buffer);
    const attachments = Message.getAttachments(email);
    expect(attachments).to.exist;
    expect(attachments.length).to.be.greaterThan(0);
  });

  it("should extract all image attachments from an email", async () => {
    const path = `${__dirname}/EmailWithImagesAndPDF.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);
    const attachments = Message.getAttachments(email);

    expect(attachments).to.exist;
    expect(attachments.length).to.equal(4);
    expect(attachments[0]?.contentType).to.equal("application/pdf");
    expect(attachments[1]?.contentType).to.equal("image/png");
    expect(attachments[2]?.contentType).to.equal("image/png");
    expect(attachments[3]?.contentType).to.equal("image/png");
    expect(attachments[0]?.filename).to.equal("life.pdf");
    expect(attachments[1]?.filename).to.equal("rorys.png");
    expect(attachments[2]?.filename).to.equal("rack.png");
    expect(attachments[3]?.filename).to.equal("trader.png");
  });

  it("shouldn't parse embedded image attachment ", async () => {
    const path = `${__dirname}/EmailWithHTML+EmbeddedImg.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);
    let attachments = Message.getAttachments(email);
    const html = Message.getHTML(email);

    if (EmailImporter.shouldConvertHTMLtoPDF(html, attachments)) {
      attachments = EmailImporter.findPossibleReceipts(html ?? "", attachments);
    }
    expect(attachments.length).to.equal(0);
  });

  it("shouldn't parse sender's email signature attachments", async () => {
    const path = `${__dirname}/EmailWithBusinessCard.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);
    let attachments = Message.getAttachments(email);
    const html = Message.getHTML(email);

    if (EmailImporter.shouldConvertHTMLtoPDF(html, attachments)) {
      attachments = EmailImporter.findPossibleReceipts(html ?? "", attachments);
    }

    expect(attachments.length).to.equal(0);
  });

  it("should parse all image attachments", async () => {
    const path = `${__dirname}/EmailWith3JPGs.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);
    let attachments = Message.getAttachments(email);
    const html = Message.getHTML(email);

    if (EmailImporter.shouldConvertHTMLtoPDF(html, attachments)) {
      attachments = EmailImporter.findPossibleReceipts(html ?? "", attachments);
    }

    expect(attachments.length).to.equal(3);
  });

  it("Should parse email with empty subject ", async () => {
    const path = `${__dirname}/EmptySubject.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);

    const subjectEmail = email.subject ? email.subject.toLowerCase().trim() : "";
    expect(subjectEmail).to.exist;
    expect(subjectEmail).to.equal("");
  });

  it("Should use text from body if failed to get html body ", async () => {
    const path = `${__dirname}/EmailWithTextAsHtml.eml`;
    const buffer = fs.readFileSync(path, "utf8");
    const email = await Message.parse(buffer);
    let html = Message.getHTML(email);
    expect(html).to.equal(false);

    const text = Message.getTextAsHtml(email);
    html = text;
    expect(html).to.not.equal(false);
  });

  it("should extract a PDF from an email", async () => {
    const path = `${__dirname}/EmailWithPDF.eml`;
    const buffer = fs.readFileSync(path, "utf8");

    const email = await Message.parse(buffer);
    const attachment = Message.getPDF(email);
    expect(attachment).to.exist;

    expect(attachment!.contentType).to.equal("application/pdf");
    expect(attachment!.filename).to.equal("Test Receipt.pdf");
  });

  it("should extract an event from an email", async () => {
    const path = `${__dirname}/EmailWithEventAndPDF.eml`;
    const buffer = fs.readFileSync(path, "utf8");

    const email = await Message.parse(buffer);

    const calendar = Message.getCalendar(email);
    expect(calendar).to.exist;
    // @ts-expect-error TS18048
    expect(calendar.contentType).to.equal("text/calendar");
    // @ts-expect-error TS18048
    expect(calendar.filename).to.equal("invite.ics");
  });

  it("should extract an event and PDF from an email", async () => {
    const path = `${__dirname}/EmailWithEventAndPDF.eml`;
    const buffer = fs.readFileSync(path, "utf8");

    const email = await Message.parse(buffer);

    const calendar = Message.getCalendar(email);
    expect(calendar).to.exist;
    // @ts-expect-error TS18048
    expect(calendar.contentType).to.equal("text/calendar");
    // @ts-expect-error TS18048
    expect(calendar.filename).to.equal("invite.ics");

    const pdf = Message.getPDF(email);
    expect(pdf).to.exist;
    expect(pdf!.contentType).to.equal("application/pdf");
    expect(pdf!.filename).to.equal("Test Receipt.pdf");
  });

  it("should choose to convert HTML to PDF if email does not have a PDF already attached", () => {
    const html = "<html><body>This is my email body in HTML form.</body></html>";

    const attachments = [{ contentType: "application/text" }];
    const result = EmailImporter.shouldConvertHTMLtoPDF(html, attachments);
    expect(result).to.be.true;
  });

  it("should not choose to convert HTML to PDF if email has a PDF already attached", () => {
    const html = "<html><body>This is my email body in HTML form.</body></html>";

    const attachments = [{ contentType: "application/pdf" }];
    const result = EmailImporter.shouldConvertHTMLtoPDF(html, attachments);
    expect(result).to.be.false;
  });

  it("should not choose to convert HTML to PDF if email doesn't have an HTML body", () => {
    const attachments = [{ contentType: "application/pdf" }];
    const result = EmailImporter.shouldConvertHTMLtoPDF(null, attachments);
    expect(result).to.be.false;
  });

  it("should extract contacts from a calendar invite", () => {
    const path = `${__dirname}/MultiAttendee.ics`;
    const buffer = fs.readFileSync(path, "utf8");

    const event = new CalendarEvent(buffer);
    console.log();
    console.log(event.organizer);
    console.log();
    console.log(event.subject);
    console.log();
    console.log(event.attendees);
  });

  it("should create a graphic of an HTML receipt in an email", { skip: true }, async () => {
    const path = `${__dirname}/EmailWithHTML.eml`;
    const buffer = fs.readFileSync(path, "utf8");

    const email = await Message.parse(buffer);
    const html = Message.getHTML(email) || "";
    const pdf = await UtilsService.createFromHTML({ ctx, html, type: "pdf" });
    expect(pdf).to.exist;
  });

  it("INT: should find a user by email address", { skip: true }, async () => {
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID, userid: ctx.user.loginID });
    ctx.params!.LambdaServiceRequest = Services.LambdaServiceRequest;

    const [directoryEntry] = await DirectoryClient.findUserByEmail("steve.brown@centerid.com", ctx);
    expect(directoryEntry).to.exist;
    expect(directoryEntry?.env).to.equal("prod");
    expect(directoryEntry?.firstName).to.equal("Steven");
    expect(directoryEntry?.lastName).to.equal("Brown");
    expect(directoryEntry?.orgID).to.equal("12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4");
    expect(directoryEntry?.userID).to.equal("59823cfbe6c21b5be539df6c");
  });

  it("INT: should be able to get a URL to upload a receipt", { skip: true }, async () => {
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID, userid: ctx.user.loginID });
    ctx.params!.LambdaServiceRequest = Services.LambdaServiceRequest;

    const [directoryEntry] = await DirectoryClient.findUserByEmail("steve.brown@centerid.com", ctx);
    const { URI } = await ReceiptsClient.getSubmissionURL(ctx, {
      // @ts-expect-error TS18048
      env: directoryEntry.env,
      // @ts-expect-error TS18048
      orgID: directoryEntry.orgID,
      // @ts-expect-error TS18048
      userID: directoryEntry.userID,
      fileName: "test.pdf",
      contentType: "application/pdf",
    });

    expect(URI).to.exist;
    expect(URI.indexOf("unexpensed")).to.not.equal(-1);
  });

  it(
    "INT: should be able to upload a receipt image using the API",
    { skip: true, timeout: 10000 },
    async () => {
      ctx.requestID = Utils.newID();
      ctx.logger.set({ requestid: ctx.requestID, userid: ctx.user.loginID });
      ctx.params!.LambdaServiceRequest = Services.LambdaServiceRequest;

      const path = `${__dirname}/EmailWithPDF.eml`;
      const buffer = fs.readFileSync(path, "utf8");
      const email = await Message.parse(buffer);

      const attachment = Message.getPDF(email);
      expect(attachment).to.exist;
      expect(attachment!.contentType).to.equal("application/pdf");
      expect(attachment!.filename).to.equal("Test Receipt.pdf");

      const [directoryEntry] = await DirectoryClient.findUserByEmail(
        "steve.brown@centerid.com",
        ctx,
      );
      const uploadURL = await ReceiptsClient.upload(
        { ...directoryEntry!, emailAddress: "steve.brown@centerid.com" },
        attachment!,
        ctx,
      );
      expect(uploadURL).to.exist;
      expect(uploadURL!.indexOf("unexpensed")).to.not.equal(-1);
    },
  );

  it("INT: should be able to process an email", { skip: true, timeout: 5000 }, async () => {
    const bucket = "cid-all-expense-emails-0c889f38-b921-4641-b5c6-1c1c83cbc228";
    const key = "0l12itvjfestimv74aqmmob5aapu7mjvpugj4301";

    Lambda.injectDependencies({
      LambdaServiceRequest: Services.LambdaServiceRequest,
      S3: AWS.S3,
      SNS: AWS.SNS,
    });

    await simulateS3Event(bucket, key);
  });
});

async function simulateS3Event(bucket, key) {
  return new Promise((resolve, reject) => {
    const event = {
      Records: [
        {
          eventVersion: "2.1",
          eventSource: "aws:s3",
          awsRegion: "us-west-2",
          eventTime: "2019-08-21T23:06:39.830Z",
          eventName: "ObjectCreated:Put",
          userIdentity: {
            principalId: "AWS:AIDAJF4DQJXXZUH7QKSIS",
          },
          requestParameters: {
            sourceIPAddress: "10.88.91.128",
          },
          responseElements: {
            "x-amz-request-id": "038A44175BC35174",
            "x-amz-id-2":
              "J9D/Zz2o40abUu6J0y8/N8TWQO/kNn2/Nr7Ww60d6UugnmMkZbqywCJoSHEjzAxF14ucorvC5KU=",
          },
          s3: {
            s3SchemaVersion: "1.0",
            configurationId: "bdc891e1-3e1e-4009-8b1d-6180a3557aec",
            bucket: {
              name: bucket,
              ownerIdentity: {
                principalId: "A1NB4B2VK1U524",
              },
              arn: `arn:aws:s3:::${bucket}`,
            },
            object: {
              key,
              size: 307668,
              eTag: "4f8e6efa1944197210dcbebbc015791f",
              sequencer: "005D5DCE7FBBEF6254",
            },
          },
        },
      ],
    };

    // Inject the function that says how much time we have left before Lambda gets shut down.
    const context = {
      awsRequestId: Utils.newID(),
      functionName: packageJSON.name,
      invokedFunctionArn: "x:y:z:bruce:563373298995",
      callbackWaitsForEmptyEventLoop: false,
      functionVersion: "string",
      memoryLimitInMB: "string",
      logGroupName: "string",
      logStreamName: "string",
      fail: () => {
        // do nothing
      },
      succeed: () => {
        // do nothing
      },
      getRemainingTimeInMillis: () => {
        return 1000;
      },
      done: (err, data) => {
        return err ? reject(err) : resolve(data);
      },
    };

    void Lambda.handler(event, context, (err, data) => {
      return err ? reject(err) : resolve(data);
    });
  });
}
