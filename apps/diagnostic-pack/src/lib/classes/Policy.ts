import type { ILogger } from "@core/logger";

import { Request } from "./Request";

export type IPolicyType = "rules" | "fields" | "forms";

export type IPolicyRequest = {
  getForOrg(
    orgID: string,
    policyType: IPolicyType,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
};

export class Policy extends Request implements IPolicyRequest {
  constructor(logger: ILogger) {
    super(logger, "policies");
  }

  async getForOrg(
    orgID: string,
    policyType: IPolicyType,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.setUser({ orgID });

    data[policyType] = await this.get(`/v3.0/${policyType}`);
    return data;
  }
}
