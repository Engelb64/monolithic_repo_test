import { simpleParser as parseEmail, type Source } from "mailparser";

import type { IAttachment, IParsedEmail } from "../types/local-types";

export default class Message {
  parsedEmail = null;
  rawEmail: Buffer | null = null;

  constructor(rawEmail?: Buffer) {
    if (!rawEmail) throw new Error("Missing rawEmail.");
    this.rawEmail = rawEmail;
  }

  static getAttachment(message: IParsedEmail, contentType: string) {
    for (const attachment of message.attachments ?? []) {
      if (attachment.contentType === contentType) return attachment;
    }
  }

  static getAttachments(message: IParsedEmail): IAttachment[] {
    return message.attachments ?? [];
  }

  static getCalendar(message: IParsedEmail) {
    return Message.getAttachment(message, "text/calendar");
  }

  static getHTML(message: IParsedEmail): string | undefined {
    return message.html;
  }

  static getTextAsHtml(message: IParsedEmail): string | undefined {
    return message.textAsHtml;
  }

  static getPDF(message: IParsedEmail): IAttachment | undefined {
    return Message.getAttachment(message, "application/pdf");
  }

  static unquote(s: string): string {
    const replaceRegex = /['"]+/g;
    return s ? s.replace(replaceRegex, "") : "";
  }

  static async parse(buffer: Source): Promise<IParsedEmail> {
    // remove any embedded quotes that mess up comparisons
    // CV3-16687 had "'application/pdf'" not equal to "application/pdf"
    // @ts-expect-error TS2322
    const parsed: IParsedEmail = await parseEmail(buffer);
    for (const attachment of parsed.attachments!) {
      if (attachment.contentType) {
        attachment.contentType = Message.unquote(attachment.contentType);
      }
      if (attachment.originalContentType) {
        attachment.originalContentType = Message.unquote(attachment.originalContentType);
      }
    }
    return parsed;
  }
}
