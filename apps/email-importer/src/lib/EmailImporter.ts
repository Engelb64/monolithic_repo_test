import type { S3Event } from "aws-lambda";
import type { GetObjectOutput } from "aws-sdk/clients/s3";

import { UtilsService } from "@core/center-sdk";
import {
  CIDError,
  RoleCode,
  Utils,
  type IContext,
  type IDependencies,
  type ILambdaContext,
  type IUser,
} from "@core/common";
import { MicroService } from "@core/service";

import type { IAttachment, IParsedEmail } from "../types/local-types";
import DirectoryClient from "./DirectoryClient";
import Message from "./Message";
import ReceiptsClient from "./ReceiptsClient";
import S3 from "./S3";
import SpenderAgentClient, { type SpenderAgentInvokeBody } from "./SpenderAgentClient";

const PDF_CONTENT_TYPE = "application/pdf";
const ACCEPTED_CONTENT_TYPES = new Set([
  PDF_CONTENT_TYPE,
  "image/jpeg",
  "image/jpg",
  "image/png",
  "text/html",
]);
const MIN_SIZE = 70000; // min size in bytes for image attachment to be parsed

export type DirectoryEntry = Awaited<ReturnType<typeof DirectoryClient.findUserByEmail>>[number];

export default class EmailImporter extends MicroService {
  constructor(packageJSON: unknown, dependencies: IDependencies) {
    super(packageJSON, dependencies);
  }

  createContext(context: ILambdaContext): IContext {
    const ctx = this.createCIDContext(context);
    ctx.params = this.params;
    ctx.requestID = context.invokeid || Utils.newID();
    ctx.logger.set({ requestID: ctx.requestID });
    ctx.user = {
      ID: "000000-000000-000000-000000",
      loginID: "email.importer@centerid.com",
      roles: [RoleCode.CR],
    } as IUser;

    ctx.logger.set({ userid: ctx.user.loginID });
    return ctx;
  }

  static hasPDFAttachment(attachments: IAttachment[]): boolean {
    for (const attachment of attachments) {
      if (attachment.contentType.toLowerCase() === PDF_CONTENT_TYPE) return true;
    }

    return false;
  }

  async invoke(event: S3Event, context: ILambdaContext) {
    const ctx = this.createContext(context);
    let data: GetObjectOutput | null = null;

    //We only care about "ObjectCreated:Put" events.
    //When we "move" the object to the "unprocessed" folder, it will raise an "ObjectCreated:Copy" event.
    //We want to ignore it since we don't want to try and import emails that have already been imported.
    const [record] = event.Records;
    if (!record) {
      ctx.logger.info(`No records found in event. Bailing out.`);
      return;
    }

    ctx.logger.info(`${record.eventName} event received.`, event);
    if (record.eventName !== "ObjectCreated:Put") {
      ctx.logger.info(`Nothing to do. Bailing out.`);
      return;
    }

    const bucket = record.s3.bucket.name;
    const { key } = record.s3.object;

    ctx.logger.info("Loading email file from S3...", { bucket, key });
    try {
      data = await S3.getObject(bucket, key, ctx);
    } catch (error) {
      ctx.logger.error(`Unable to get S3 Object from ${bucket}:${key}`, { error });
    }
    if (data) {
      //Only try to import items in the "unprocessed" folder.
      const isTest = key.startsWith("test");
      if (key.startsWith("unprocessed") || isTest) {
        ctx.logger.info(`Processing email file ${key}...`);

        try {
          await this.import(key, data.Body as Buffer, ctx);
          const destinationKey = isTest
            ? key.replace("test/", "test/processed/")
            : key.replace("unprocessed", "processed");
          ctx.logger.info(`Moving email file to ${destinationKey} folder...`, {
            sourceKey: key,
            destinationKey,
          });

          await S3.renameObject(ctx, {
            bucket,
            fromKey: key,
            toKey: destinationKey,
          });
        } catch (err) {
          ctx.logger.error("Error processing email file.", err);
        }
      }
    }
    ctx.logger.info("Done.");
  }

  async import(emailKey: string, buffer: Buffer, ctx: IContext) {
    ctx.logger.info("In import()...");

    /*
			First determine the type of message.
			Options:
				Email with no attachments
				Email with HTML
				Email with calendar event attached
				Email with PDF attached
				Email with calendar event and PDF attached
				Email with images attached
		*/

    let email: IParsedEmail | null = null;
    try {
      ctx.logger.info("Parsing email...");
      email = await Message.parse(buffer);
    } catch (err) {
      ctx.logger.error("Failed to parse email.", err);
      return;
    }

    const senderEmail = email.from.value[0]?.address.toLowerCase();
    const subjectEmail = email.subject ? email.subject.toLowerCase().trim() : "";

    if (!senderEmail) {
      ctx.logger.info("Email has no sender. Skipping...");
      return;
    }

    let html = Message.getHTML(email);
    if (html) ctx.logger.info(`Email has HTML content.`);

    let attachments: IAttachment[] = Message.getAttachments(email);
    if (attachments && attachments.length !== 0)
      ctx.logger.info(`Email has ${attachments.length} attachments.`);

    if (!html) {
      html = Message.getTextAsHtml(email);
    }

    if (!html && attachments.length === 0) {
      ctx.logger.info("Nothing to process. Skipping...");
      return;
    }

    //Since we have data we can possibly work with, no we can take the performance hit
    //and look for a user with the sender's email address.
    let directoryEntries: DirectoryEntry[] | null = null;
    let isCenterUser = false;
    try {
      directoryEntries = await DirectoryClient.findUserByEmail(senderEmail, ctx);
    } catch (err) {
      ctx.logger.error("Failed to find a sender-user:", err);
      isCenterUser = false;
    }

    if (directoryEntries?.length) {
      isCenterUser = true;
      directoryEntries = directoryEntries.map((item) => ({
        ...item,
        emailAddress: senderEmail,
      }));

      for (const item of directoryEntries) {
        const fullName = EmailImporter.getFullName(item);
        const envName = item.env.toUpperCase();
        ctx.logger.info(
          `Sender is ${fullName} in ${envName} with email subject: ${subjectEmail}...`,
        );
      }
    } else {
      ctx.logger.warn(`Sender is not a center user with email subject: ${subjectEmail}...`);
    }

    let receiverAddress = "";
    const arrayFromSubject = subjectEmail.split(" ");
    const emailValidator = new RegExp(/^[\w-+\.]+@([\w-]+\.)+[\w-]{2,}$/i);
    let hasEmailSubject = false;
    let countEmails = 0;
    arrayFromSubject.forEach((subjectAddress) => {
      if (emailValidator.test(subjectAddress)) {
        hasEmailSubject = true;
        receiverAddress = subjectAddress;
        countEmails++;
      }
    });

    // Check if sender is not in black list
    const emailInBlackList = await EmailImporter.isNotValidEmail(ctx, senderEmail);
    if (emailInBlackList && !(directoryEntries?.length && senderEmail === receiverAddress)) {
      ctx.logger.info(`Sender ${senderEmail} is in a black list.`);
      return;
    }

    if (countEmails !== 1) {
      hasEmailSubject = false;
    }

    // If email has a valid email address in subject line and the email address is from the same org as a sender,
    // route the receipts into the subject-email receipt bin; otherwise, send email notification to the sender
    // to check the email address from the subject line
    if (hasEmailSubject) {
      const subjectEntries = await DirectoryClient.findUserByEmail(receiverAddress, ctx).catch(
        (ex) => {
          ctx.logger.error("failed to find a subject-user", ex);
        },
      );

      if (subjectEntries?.length) {
        directoryEntries = subjectEntries.map((item) => ({
          ...item,
          emailAddress: receiverAddress,
        }));

        for (const item of directoryEntries) {
          const fullName = EmailImporter.getFullName(item);
          ctx.logger.info(`The receipt is being forwarded to ${fullName} receipt bin...`);
        }
      } else {
        if (isCenterUser && directoryEntries?.length) {
          const errors: unknown[] = [];
          for (const directoryEntry of directoryEntries) {
            try {
              await EmailImporter.sendReceiptEmail({
                directoryEntry,
                receiverAddress,
                senderEmail,
                ctx,
              });
              ctx.logger.warn("Forwarding receipt to non-existing user notification is sent");
            } catch (err) {
              ctx.logger.error(
                `Failed to send receipt forwarding notification email to user ${directoryEntry?.userID}.`,
                err,
              );
              errors.push(CIDError.exposeErrorProperties(err));
            }
          }
          if (errors.length) {
            throw new CIDError("Error forwarding receipt notification", {
              cause: errors[0],
              details: { errors },
            });
          }
        } else {
          ctx.logger.warn("Recipient is not a center user.");
        }
      }
    } else {
      ctx.logger.info(`Subject ${receiverAddress} doesn't contain a valid email address`);
    }

    //If the email has embedded HTML, then convert it to PDF and add it as an attachment to
    //make subsequent processing easier.
    if (html) {
      // this check is always true
      if (EmailImporter.shouldConvertHTMLtoPDF(html, attachments)) {
        // check whether attachments are images embedded in the HTML
        // or images from sender's email signature
        // if so, remove them since they are going to be parsed as part of HTML
        attachments = EmailImporter.findPossibleReceipts(html, attachments);

        // TODO: is there value in processing attachments AND html content?
        if (attachments.length === 0) {
          ctx.logger.info("Converting HTML to PDF....");

          const content = await UtilsService.createFromHTML({
            ctx,
            html,
            type: "pdf",
          });

          if (content) {
            //More than likely, the attachments are images that are embedded in the HTML.
            //By converting the whole email to PDF, we implicitly include the body and images.
            //So we will forget about the image attachments, and just upload the PDF.
            ctx.logger.info("Including HTML body as an attachment");
            attachments.push({
              content,
              contentType: PDF_CONTENT_TYPE,
              originalContentType: "text/html",
              filename: Utils.newID() + ".pdf",
            });
          }
        } else {
          ctx.logger.info("Parsing attachments");
        }
      } else {
        ctx.logger.info(
          "Email has HTML and one or more PDFs attached. PDF will not be generated from HTML.",
        );
      }
    }

    if (directoryEntries?.length) {
      let attachmentsSaved = 0;
      for (const attachment of attachments) {
        //Create a fully-qualified file name to prevent overwrites.
        const emailShortKey = emailKey.replace(/unprocessed\/|test\//g, "");
        attachment.filename = `${emailShortKey}-${attachment.filename}`;

        if (ACCEPTED_CONTENT_TYPES.has(attachment.contentType.toLowerCase())) {
          //Now build the POST body for the spender agent.
          const body: SpenderAgentInvokeBody = {
            attendees: null,
            businessPurpose: null,
            receiptImageURL: null,
            contentType: attachment.contentType,
            originalContentType: attachment.originalContentType,
          };

          for (const directoryEntry of directoryEntries) {
            ctx.logger.info(
              `Importing attachment "${attachment.filename}" (${attachment.contentType}) to ${directoryEntry.userID}...`,
            );

            if (!body.receiptImageURL) {
              body.receiptImageURL = await ReceiptsClient.upload(directoryEntry, attachment, ctx);
            }

            if (body.receiptImageURL) {
              attachmentsSaved++;

              //Notify the spender agent that it has work to do.
              ctx.logger.info(
                `Notifying Spender Agent service that a receipt image was uploaded to ${directoryEntry.userID}...`,
              );
              await SpenderAgentClient.invoke(ctx, {
                env: directoryEntry.env,
                orgID: directoryEntry.orgID,
                userID: directoryEntry.userID,
                body,
              });
            }
          }
        } else {
          ctx.logger.info(
            `Skipping attachment "${attachment.filename}" because ${attachment.contentType} is not a supported content type.`,
            { ...attachment, content: undefined },
          );
        }
      }

      if (attachmentsSaved === 0) {
        const [directoryEntry] = directoryEntries;
        ctx.logger.info("NO_RECEIPTS_IMPORTED", {
          reason: "No receipts imported",
          user: `${directoryEntry?.emailAddress} (${directoryEntry?.firstName} ${directoryEntry?.lastName})`,
        });
      }
    }
  }

  static findPossibleReceipts(html: string, attachments: IAttachment[]) {
    return attachments.filter((attachment) => {
      return !(
        (attachment.filename && html.includes(attachment.filename)) ||
        (attachment.size && attachment.size < MIN_SIZE) ||
        attachment.contentDisposition === "inline"
      );
    });
  }

  static async sendReceiptEmail({
    directoryEntry,
    receiverAddress,
    senderEmail,
    ctx,
  }: {
    ctx: IContext;
    directoryEntry: DirectoryEntry;
    receiverAddress: string;
    senderEmail: string;
  }) {
    ctx.logger.info(
      `${receiverAddress} isn't a valid user in the same org, attaching receipts to the sender ${senderEmail} and notifying them`,
    );

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/receiptemail/private",
      ctx,
    );

    const userData = {
      orgID: directoryEntry?.orgID,
      firstName: directoryEntry?.firstName,
      lastName: directoryEntry?.lastName,
      emailAddress: directoryEntry?.emailAddress,
    };

    request.checkOrg = true; // force receiver to use our provided orgid
    request.queryParams = { orgid: directoryEntry?.orgID };
    request.body = {
      user: {
        ID: directoryEntry?.userID,
        ...userData,
      },
      emailSubject: receiverAddress,
    };
    return await request.send();
  }

  static shouldConvertHTMLtoPDF(html, attachments) {
    if (!html) return false;
    return !EmailImporter.hasPDFAttachment(attachments);
  }

  static isNotValidEmail = async (ctx: IContext, email: string) => {
    try {
      const emailsBlackList: string[] =
        (await ctx.queryConfig?.("emails/emails-black-list.json")) ?? [];

      return emailsBlackList.includes(email);
    } catch (error) {
      ctx.logger.error("Failed to get emails black list", { error });
      return false;
    }
  };

  static getFullName = (entry: DirectoryEntry) =>
    `${entry.firstName} ${entry.lastName} (${entry.emailAddress})`;
}
