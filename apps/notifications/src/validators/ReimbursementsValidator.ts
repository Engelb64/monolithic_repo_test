import { Validators } from "@core/service";

import type { IEmailNotification } from "../types";
import { BaseValidator } from "./BaseValidator";

export class ReimbursementsValidator extends BaseValidator {
  protected schemaValidation = "ReimbursementsUpdate";

  validateData(data: IEmailNotification) {
    const errors = Validators.SchemaValidator.validate(data, this.getValidationSchema());
    if (errors.length) return errors;
    if (data.isEnabled && !data?.recipients?.length) {
      errors.push({
        property: "Recipients",
        message: "Recipients can't be empty",
      });
    }
    return errors;
  }
}
