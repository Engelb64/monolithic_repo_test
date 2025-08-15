import type { Readable } from "stream";
import _ from "lodash";
import { simpleParser } from "mailparser";

import { ApiResponse, isValidEmail, type IApiResponse, type IContext } from "@core/common";

import { getValidEmailFromInvalid } from "../api/helpers";
import {
  getSMTPConfig,
  initializeEmailTransporter,
  sendWithRetry,
  type ISMTPConfig,
} from "./helpers";

// sadly no Typescript defn found anywhere for these structures
export type S3ReceiptAction = {
  // where the mail file was dropped
  bucketName: string;
  // full "filename" in s3 bucket including folder
  objectKey: string;
  // "folder" in s3 bucket
  objectKeyPrefix: string;
  // SNS topic we received this on
  topicArn: string;
  type: "S3";
};

export type SESEmailReceiptEvent = {
  mail: {
    commonHeaders: any;
    // addresses sent to
    destination: string[];
    // sending email address
    source: string;
    timestamp: string;
  };
  notificationType: "Received";
  receipt: {
    // addresses sent to
    action: S3ReceiptAction;
    recipients: string[];
    timestamp: string;
  };
};
export type EmailUser = {
  address: string;
  name: string;
};

export type ParsedEmail = {
  date: string;
  from: EmailUser;
  html: string;
  raw: any;
  subject: string;
  text: string;
  to: EmailUser[];
};

export class ReplyTo {
  static async handleReplyToMessage(ctx: IContext, message: string): Promise<IApiResponse> {
    const config: ISMTPConfig = await getSMTPConfig(ctx);

    // we only want to forward from one place at a time
    if (!config.forwardResponses) {
      ctx.logger.verbose("email forwarding disabled due to smtp config file");
      return ApiResponse.noContent();
    }

    try {
      let emailReceiptEvent: SESEmailReceiptEvent;

      // parse as JSON if possible
      try {
        emailReceiptEvent = JSON.parse(message);
        ctx.logger.verbose("replyto response received", { emailReceiptEvent });
      } catch {
        // it was a string
        ctx.logger.warn("failed to parse SNS event", { message });
        return ApiResponse.noContent();
      }

      const s3Details: S3ReceiptAction = emailReceiptEvent?.receipt?.action;
      if (!s3Details || s3Details.type != "S3") {
        ctx.logger.warn("unable to handle event", { emailReceiptEvent });
        return ApiResponse.noContent();
      }

      // retrieve the email contents
      const mailContentsStream = ctx.params?.s3UtilsV2?.readFileStream(
        s3Details.bucketName,
        s3Details.objectKey,
      );

      // parse
      // @ts-expect-error TS2345
      const parsed = await ReplyTo.parseRawMail(ctx, mailContentsStream);

      // forward if appropriate
      const supportEmails: EmailUser[] = _.filter(
        parsed.to,
        ReplyTo.isSupportEmailAddress.bind(ReplyTo),
      );

      if (supportEmails.length) {
        const [supportEmail] = supportEmails;
        // @ts-expect-error TS2345
        await ReplyTo.forwardEmail(ctx, supportEmail, parsed, config);
      }
    } catch (ex) {
      ctx.logger.warn("failed to parse or handle message", { ex });
    }

    return ApiResponse.accepted();
  }

  // TODO: improve if needed for more scenarios
  static isSupportEmailAddress(toEmail: EmailUser): boolean {
    const s = toEmail.address;
    return (
      (s.startsWith("support@") && s.indexOf("centercard.com") > 0) ||
      s.indexOf("getcenter.com") > 0
    );
  }

  static async parseRawMail(ctx: IContext, message: string | Readable): Promise<ParsedEmail> {
    let parsed: ParsedEmail;

    try {
      // parse
      const raw = await simpleParser(message, {
        skipHtmlToText: false,
        skipTextToHtml: true,
      });

      // extract the addresses
      parsed = {
        // @ts-expect-error TS2322
        to: _.get(raw, "to.value"),
        // @ts-expect-error TS2322
        from: _.get(raw, "from.value[0]"),

        // other goodness
        // @ts-expect-error TS2322
        date: raw.date,
        // @ts-expect-error TS2322
        subject: raw.subject,
        // @ts-expect-error TS2322
        text: raw.text,
        // @ts-expect-error TS2322
        html: raw.html,
        raw,
      };
    } catch (ex) {
      ctx.logger.warn("failed to parse message", { ex });
    }

    // @ts-expect-error TS2454
    return parsed;
  }

  // static async prepareConfiguration(ctx) {
  // 	const promises = [
  // 		getSMTPConfig(ctx),
  // 		initializeEmailTransporter(ctx)
  // 	];

  // 	const [SMTPConfig, transporter] = await Promise.all(promises);
  // 	return { SMTPConfig, transporter };
  // };

  static async forwardEmail(
    ctx: IContext,
    to: EmailUser,
    email: ParsedEmail,
    SMTPConfig: ISMTPConfig,
  ) {
    const transporter = await initializeEmailTransporter(ctx);

    const forwardEmailAddress = _.get(SMTPConfig, "forwardEmailAddress", "support@getcenter.com");

    const sender = `${email.from.name} <${email.from.address}>`;
    ctx.logger.verbose(
      `forwarding support email from ${email.from.address} to ${forwardEmailAddress}`,
    );

    let toAddress = to.address;

    if (!isValidEmail(toAddress)) {
      toAddress = getValidEmailFromInvalid(toAddress);
    }

    const message = {
      headers: {},
      to: `Support <${forwardEmailAddress}>`,
      from: String(toAddress), // can only send "from" a verified address
      subject: `FWD: ${email.subject} from ${sender}`,
      text: email.text,
      html: email.html,
    };

    ctx.logger.verbose("forwarding email:", { message });

    // direct to SFDC
    return await sendWithRetry(ctx, transporter, forwardEmailAddress, message, 3, true);
  }
}
