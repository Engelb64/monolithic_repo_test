import type { CognitoIdentityServiceProvider } from "aws-sdk";

import { ApiResponse, type IContext } from "@core/common";

import { Cognito, MINIMUM_PASSWORD_LENGTH } from "../../cognito";
import type { CreateUserContext, CreateUserInput, InitializeCreateUserContextInput } from "./types";

export default class CognitoCreateUserContext implements CreateUserContext {
  private constructor(
    private readonly ctx: IContext,
    private readonly createUserInput: CreateUserInput,
    private readonly preExistingAuthUser?: CognitoIdentityServiceProvider.AdminGetUserResponse,
  ) {}

  public static async initialize(
    ctx: IContext,
    input: InitializeCreateUserContextInput,
  ): Promise<CreateUserContext> {
    const preExistingAuthUser = input.isMultiEntityEnabled
      ? await Cognito.getUser(input.email, ctx)
      : undefined;

    return new CognitoCreateUserContext(ctx, input, preExistingAuthUser);
  }

  public getType(): string {
    return "Cognito";
  }

  public shouldSendWelcomeEmail(): boolean {
    return !this.preExistingAuthUser;
  }

  public async createUser(): Promise<void> {
    try {
      if (this.preExistingAuthUser) {
        if (!this.preExistingAuthUser.Enabled) {
          await Cognito.unblockUser(this.createUserInput.email, this.ctx);
          await Cognito.updateUserOrgIDAndUserID(this.ctx, {
            username: this.createUserInput.email,
            newOrgID: this.createUserInput.orgID,
            newUserID: this.createUserInput.orgUserID,
          });
        }
      } else {
        const request = {
          requestBody: {
            loginID: this.createUserInput.email,
            firstName: this.createUserInput.firstName,
            lastName: this.createUserInput.lastName,
            password: this.createUserInput.password,
          },
        };

        await Cognito.createUser(
          request,
          this.createUserInput.orgID,
          this.createUserInput.orgUserID,
          this.ctx,
        );
      }
    } catch (e) {
      // @ts-expect-error TS18046
      if (e.code === "InvalidPasswordException") {
        throw ApiResponse.invalidRequest(
          `The password must be at least ${MINIMUM_PASSWORD_LENGTH} characters long, and contain an upper and lower-case letter, a number, and a special character.`,
        );
      }

      throw e;
    }
  }

  public async rollback(): Promise<void> {
    if (!this.preExistingAuthUser) {
      await Cognito.deleteUser(this.createUserInput.email, this.ctx);
    } else if (this.preExistingAuthUser && !this.preExistingAuthUser.Enabled) {
      // If user was blocked - block it again
      await Cognito.blockUser(this.createUserInput.email, this.ctx);
    }
  }
}
