import type { IOrganization } from "@core/center-sdk";

import { Invoker } from "../../utils/Invoker";

export class OrganizationService {
  private invoker;

  constructor(env: string) {
    this.invoker = new Invoker("organizations", "stable", env);
  }

  public async get(orgID: string) {
    const params = {
      path: {
        organizationID: orgID,
      },
      query: {
        orgid: orgID,
      },
    };

    return await this.invoker.send("GET", "/v3.0/{organizationID}", params);
  }

  public async getByAccountCode(accountCode): Promise<IOrganization[]> {
    const params = {
      query: {
        accountcode: accountCode,
        orgid: "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4",
        limit: "25",
      },
    };

    return await this.invoker.send("GET", "/v3.0", params);
  }

  public async iterate(fn: (org: IOrganization) => Promise<boolean>, accountCode?: string) {
    const orgs: IOrganization[] = [];
    let offset: string | undefined;

    do {
      const orgResponse = await this.getOrgs(offset, accountCode);
      offset = orgResponse.pagination?.offset;
      for (const org of orgResponse.items) {
        if (org && org.status === "active") {
          orgs.push(org);
        }
      }
    } while (offset);

    for (const org of orgs) {
      const keepGoing = await fn(org);
      if (!keepGoing) break;
    }
  }

  private async getOrgs(offset?: string, accountCode?: string): Promise<any> {
    const params: { query: { limit: string; accountcode?: string; offset?: string } } = {
      query: {
        limit: "100",
      },
    };

    if (offset) {
      params.query.offset = offset;
    }
    if (accountCode) {
      params.query.accountcode = accountCode;
    }

    return await this.invoker.send("GET", "/v3.0", params);
  }
}
