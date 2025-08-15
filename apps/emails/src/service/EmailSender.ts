import * as nodemailer from "nodemailer";

import { getSMTPConfig, type ISMTPConfig } from "./helpers";

export const EmailSender = {
  createTransport: async (ctx) => {
    const data: ISMTPConfig = await getSMTPConfig(ctx);
    const creds = {
      auth: { user: data.user, pass: data.password },
      host: data.host,
      secure: data.ssl,
      port: data.port || 465,
    };
    return nodemailer.createTransport(creds);
  },
} as const;
