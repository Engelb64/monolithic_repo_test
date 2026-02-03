import type { AuthProviderClient } from "@core/auth-provider";
import type { Organization } from "@core/auth-provider/src/domain/organization";
import type { AuthProviderUser } from "@core/auth-provider/src/domain/user";

import { IOUtils } from "./IOUtils";

const TTL = 1000 * 60 * 60 * 2; // 2 hours
const DATA_FOLDER = "../data/";
const ORGANIZATIONS_FILE_NAME = "all_orgs.json";

type FileData<T> = {
  expires: string;
  items: T[];
};

export class FronteggData {
  constructor(
    private readonly fronteggClient: AuthProviderClient,
    private readonly env: string,
  ) {}

  private getUsersFileName(orgID: string): string {
    return `frontegg-user-data-${orgID}.json`;
  }

  private getFolderName(): string {
    return `${DATA_FOLDER}/${this.env}/`;
  }

  private saveItems<T>(fileName: string, items: T[]): void {
    const expires = new Date(Date.now() + TTL).toISOString();
    const data: FileData<T> = {
      items,
      expires,
    };
    IOUtils.saveToFile(data, this.getFolderName(), fileName);
  }

  private async fetchUsers(orgID: string): Promise<AuthProviderUser[]> {
    const users = await this.fronteggClient.getAllUsers(orgID);
    this.saveItems(this.getUsersFileName(orgID), users);
    return users;
  }

  private async fetchAllOrgs(): Promise<Organization[]> {
    const organizations = await this.fronteggClient.getAllOrgs();
    this.saveItems(ORGANIZATIONS_FILE_NAME, organizations);
    return organizations;
  }

  private async getOrFetchCached<T>(
    fileName: string,
    fetchFunction: () => Promise<T[]>,
  ): Promise<T[]> {
    try {
      const data = IOUtils.loadData<FileData<T>>(`${this.getFolderName()}${fileName}`);
      if (new Date(data.expires) > new Date()) {
        console.log("returning data from cache");
        return data.items;
      }
    } catch {
      /* empty */
    }
    console.log("Fetching data from Frontegg");
    return await fetchFunction();
  }

  public async getUsers(orgID: string): Promise<AuthProviderUser[]> {
    return await this.getOrFetchCached<AuthProviderUser>(this.getUsersFileName(orgID), () =>
      this.fetchUsers(orgID),
    );
  }

  public async getOrganizations(): Promise<string[]> {
    const organizations = await this.getOrFetchCached<Organization>(
      ORGANIZATIONS_FILE_NAME,
      this.fetchAllOrgs.bind(this),
    );
    return organizations.map((organization) => organization.id);
  }
}
