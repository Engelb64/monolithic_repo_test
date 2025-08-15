export class IEmailDispatch {
  sender?: string;
  from?: string;
  // @ts-expect-error TS2564
  replyTo: string;
  toRecipients?: string[];
  // @ts-expect-error TS2564
  ccRecipients: string[];
  // @ts-expect-error TS2564
  bccRecipients: string[];
  subject?: string;
  body?: string;
  // @ts-expect-error TS2564
  priority: string;
}
