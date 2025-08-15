import { AuthenticationClient } from "auth0";
import axios, { type AxiosInstance } from "axios";

import type { IContext, ILambdaContext } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

export class AuthRateService extends MicroService {
  private visitors = new Set();

  // @ts-expect-error TS2564
  private instance: AxiosInstance;

  async invoke(_event, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    const config = await ctx.queryConfig<Record<string, string>>("auth0-config.json");
    ctx.logger.info(`CONFIG: ${JSON.stringify(config)}`);

    const { oauth } = new AuthenticationClient({
      domain: config.domain!, // mimic previous any-typed behavior
      clientId: config.clientID ?? "",
      clientSecret: config.clientSecret,
    });

    const url = config.baseURI + "/api/v2/";

    const { data: response } = await oauth.clientCredentialsGrant({ audience: url });

    const token = response.access_token;

    ctx.logger.info(`TOKEN: ${token}`);

    this.instance = axios.create({
      baseURL: url,
      timeout: 10000,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    // Getting visitors count from yesterday
    const date = new Date();
    date.setDate(date.getDate() - 1);

    const visitorsCount = await this.getVisitorsCountFromDate(ctx, date);

    return ApiResponse.ok(visitorsCount);
  }

  async getVisitorsCountFromDate(ctx: IContext, date: Date): Promise<number> {
    // Getting first log from date
    const response = await this.instance.get("/logs", {
      params: {
        q: `date:${date.toISOString().slice(0, 10)}`,
        sort: "date:1",
      },
    });

    // If there is no logs from date return 0 visitors
    if (!response.data?.length) return 0;

    // The log where to start from is the last from previous day
    const [log] = response.data;
    const from = log.log_id;
    ctx.logger.info(`FROM: ${from}`);

    date.setDate(date.getDate() + 1);

    // Max date is the next day
    const maxDate = new Date(date.toISOString().slice(0, 10));

    await this.addVisitorsRecursively(from, maxDate);

    return this.visitors.size;
  }

  async addVisitorsRecursively(from, maxDate) {
    const response = await this.instance.get("/logs", {
      params: {
        from,
        take: 100,
      },
    });

    const logs = response.data;

    if (logs.length > 0) {
      const lastLog = logs.at(-1);

      logs.forEach((log) => {
        if (
          (log.type === "sepft" || log.type === "sertft") &&
          !!log.user_name &&
          !this.visitors.has(log.user_name)
        ) {
          this.visitors.add(log.user_name);
        }
      });

      if (maxDate >= new Date(lastLog.date)) {
        await this.addVisitorsRecursively(lastLog.log_id, maxDate);
      }
    }
  }
}
