import type { IContext } from "@core/common";

import type { CombinedCreateUserContextConfig, CreateUserContext } from "./types";

export default class CombinedCreateUserContext implements CreateUserContext {
  public constructor(
    private readonly ctx: IContext,
    private readonly createUserContextConfigs: CombinedCreateUserContextConfig[],
  ) {}

  public getType(): string {
    return `Combined(${this.createUserContextConfigs
      .map((config) => config.context.getType())
      .join(", ")})`;
  }

  public shouldSendWelcomeEmail(): boolean {
    return this.createUserContextConfigs.some((config) => config.context.shouldSendWelcomeEmail());
  }

  public async createUser(): Promise<void> {
    for (const { context, ignoreErrors } of this.createUserContextConfigs) {
      try {
        await context.createUser();
      } catch (error) {
        this.ctx.logger.error(`Failed to create user with context ${context.getType()}`, {
          error,
        });

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }

  public async rollback(): Promise<void> {
    for (const { context, ignoreErrors } of this.createUserContextConfigs) {
      try {
        await context.rollback();
      } catch (error) {
        this.ctx.logger.error(
          `Failed to rollback user creation with context ${context.getType()}`,
          {
            error,
          },
        );

        if (!ignoreErrors) {
          throw error;
        }
      }
    }
  }
}
