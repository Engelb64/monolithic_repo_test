import { IEmailDispatch } from "./api/EmailDispatch";
import { IReminderEmail } from "./api/ReminderEmail";

export const EmailTypes = {
  IEmailDispatch,
  IReminderEmail,
};

export type IAttachment = {
  //type: string;
  content: any;
  contentType: string;
  cid?: string;
  contentDisposition?: any;
  contentId?: string;
  filename?: string;
  headers?: Record<string, string>[];
  // ours
  originalContentType?: string;
  partId?: string;
  release?: () => unknown;
  size?: number;
};

export * from "./api/CardBalanceEmail";

export type ISQSBody = {
  body: any;
  type: string;
};
