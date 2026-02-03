import { CIDError, type IContext } from "@core/common";

import type {
  CombinedUserManagementConfig,
  SyncUserOrganizationsResults,
  UpdateUserEmailInput,
  UpdateUserNameInput,
  UpdateUserStatusInput,
  UserManagementService,
} from "./types";

export default class CombinedUserManagement implements UserManagementService {
  public constructor(
    private readonly ctx: IContext,
    private readonly configs: CombinedUserManagementConfig[],
  ) {}

  public getType(): string {
    return `Combined(${this.configs.map((config) => config.service.getType()).join(", ")})`;
  }

  public async updateUserEmail(input: UpdateUserEmailInput): Promise<void> {
    for (const { service, ignoreErrors } of this.configs) {
      try {
        await service.updateUserEmail(input);
      } catch (error) {
        this.ctx.logger.error(`Error on updating email in ${service.getType()}`, {
          error: CIDError.exposeErrorProperties(error),
        });

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }

  public async enableUser(input: UpdateUserStatusInput): Promise<void> {
    for (const { service, ignoreErrors } of this.configs) {
      try {
        await service.enableUser(input);
      } catch (error) {
        this.ctx.logger.error(`Error on enabling user in ${service.getType()}`, { error });

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }

  public async disableUser(input: UpdateUserStatusInput): Promise<void> {
    for (const { service, ignoreErrors } of this.configs) {
      try {
        await service.disableUser(input);
      } catch (error) {
        this.ctx.logger.error(`Error on disabling user in ${service.getType()}`, { error });

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }

  public async syncUserOrganizations(email: string): Promise<SyncUserOrganizationsResults> {
    const response: Record<string, SyncUserOrganizationsResults> = {
      requestID: this.ctx.requestID!,
    };
    for (const { service, ignoreErrors } of this.configs) {
      try {
        response[service.getType()] = await service.syncUserOrganizations(email);
      } catch (error) {
        this.ctx.logger.error(`Error on syncing user organizations in ${service.getType()}`, {
          error,
        });

        if (!ignoreErrors) {
          throw error;
        }
        response[service.getType()] = `error: ${(error as Error).message}`;
      }
    }
    return response as SyncUserOrganizationsResults;
  }

  public async updateUserName(input: UpdateUserNameInput): Promise<void> {
    for (const { service, ignoreErrors } of this.configs) {
      try {
        await service.updateUserName(input);
      } catch (error) {
        this.ctx.logger.error(`Error updating user name in ${service.getType()}`, { error });

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }
}
