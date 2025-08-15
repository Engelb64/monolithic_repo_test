import type { ILogger } from "@core/logger";

import { Request } from "./Request";

export type IOrgRequest = {
  getByID(organizationID: string, data: Record<string, unknown>): Promise<Record<string, unknown>>;
};

export class Org extends Request implements IOrgRequest {
  constructor(logger: ILogger) {
    super(logger, "organizations");
  }

  async getByID(
    organizationID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    data.org = await this.get("/v3.0/{organizationID}/private", { organizationID });
    return data;
  }
}
