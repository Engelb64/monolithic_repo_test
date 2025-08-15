export type IAttachment = {
  //type: string;
  content: any;
  contentType: string;
  cid?: string;
  contentDisposition?: any;
  contentId?: string;
  filename?: string;
  headers?: any[];
  // ours
  originalContentType?: string;
  partId?: string;
  release?: () => {};
  size?: number;
};

export type IParsedEmail = {
  from: { value: { address: string }[] };
  attachments?: IAttachment[];
  html?: string;
  subject?: string;
  textAsHtml?: string;
};
