import { Inject, Injectable, Scope } from "@nestjs/common";
import { createLogger, transports, type Logger } from "winston";

import type { ContextDto } from "../context/context.dto";

@Injectable({ scope: Scope.TRANSIENT })
export class AppLogger {
  private logger: Logger;
  private env: string;

  constructor(@Inject("SERVICE_NAME") private readonly serviceName: string) {
    this.env = process.env.TSID_ENVIRONMENT || "stage";
    this.logger = createLogger({
      level: process.env.CID_LOG_LEVEL || "debug",
      transports: [new transports.Console()],
    });
  }

  error(ctx: ContextDto, message: string, meta?: Record<string, unknown>): Logger {
    const timestamp = new Date().toISOString();

    return this.logger.error({
      alias: ctx.alias,
      env: this.env,
      message,
      servicename: this.serviceName,
      requestid: ctx.requestID,
      timestamp,
      logBody: meta,
    });
  }

  warn(ctx: ContextDto, message: string, meta?: Record<string, unknown>): Logger {
    const timestamp = new Date().toISOString();

    return this.logger.warn({
      alias: ctx.alias,
      env: this.env,
      message,
      servicename: this.serviceName,
      requestid: ctx.requestID,
      timestamp,
      logBody: meta,
    });
  }

  debug(ctx: ContextDto, message: string, meta?: Record<string, unknown>): Logger {
    const timestamp = new Date().toISOString();

    return this.logger.debug({
      alias: ctx.alias,
      env: this.env,
      message,
      servicename: this.serviceName,
      requestid: ctx.requestID,
      timestamp,
      logBody: meta,
    });
  }

  verbose(ctx: ContextDto, message: string, meta?: Record<string, unknown>): Logger {
    const timestamp = new Date().toISOString();

    return this.logger.verbose({
      alias: ctx.alias,
      env: this.env,
      message,
      servicename: this.serviceName,
      requestid: ctx.requestID,
      timestamp,
      logBody: meta,
    });
  }

  info(ctx: ContextDto, message: string, meta?: Record<string, unknown>): Logger {
    const timestamp = new Date().toISOString();

    return this.logger.info({
      alias: ctx.alias,
      env: this.env,
      message,
      servicename: this.serviceName,
      requestid: ctx.requestID,
      timestamp,
      logBody: meta,
    });
  }
}
