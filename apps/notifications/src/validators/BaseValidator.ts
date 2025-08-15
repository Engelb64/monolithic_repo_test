import type { IEmailNotification, IValidationError } from "../types";

export abstract class BaseValidator {
  public static swagger: any;
  // @ts-expect-error this needs to be looked at
  protected readonly schemaValidation: string;

  constructor(swagger: any) {
    BaseValidator.swagger = swagger;
  }

  getValidationSchema() {
    return BaseValidator.swagger.definitions[this.schemaValidation];
  }

  abstract validateData(data: IEmailNotification): IValidationError[];

  protected validateRecipients(errors: IValidationError[], data: IEmailNotification): void {
    if (!data?.recipients?.length) {
      errors.push({
        property: "Recipients",
        message: "Recipients can't be empty",
      });
    }
  }
}
