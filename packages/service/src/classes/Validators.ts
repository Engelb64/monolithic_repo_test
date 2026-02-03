import { ApiResponse } from "@core/common";

const jsonSchema = require("jsonschema");
const schemaValidate = jsonSchema.validate;

// If T is an individual definition, returns never, if it is a list of definitions, return its keys
export type OpenAPIDefinitionKey<T> = T extends object
  ? T extends { type: string | string[] }
    ? never
    : keyof T
  : never;

export class SchemaValidator {
  // returns possibly empty error array
  // USAGE:
  // A. Simple class (without nested members):
  // - pass the swagger defn path as the model: swagger.definitions.MyClassName
  // B. Complex class with nested members:
  // - pass the swagger defn path with NO classname as the model: swagger.definitions
  // - pass the class name as the optional third arg: MyClassName
  static validate<T extends object>(
    request: any,
    model: T,
    className?: OpenAPIDefinitionKey<T>,
  ): any[] {
    //Validate the schema.
    let results;

    // make sure we can dereference other definitions in the same file
    if (className) {
      const validator = new jsonSchema.Validator();
      results = validator.validate(request, {
        ...model[className],
        // Model (JSON schema object) should not have "definitions" property of its own
        definitions: model,
      });
    } else {
      results = schemaValidate(request, model);
    }

    return results.errors;
  }

  // convert validation response to a callback style including any errors formatted
  static formatValidationResponse(
    errors?: {
      argument: string;
      instance: string;
      name: string;
      stack: string;
    }[],
  ): void {
    // Errors will be returned in an array. We only want to return the first one for now.
    // Makes for cleaner error messages. We may want to return an array of validation errors
    // in the future.
    const error = errors?.[0];
    if (error) {
      //Return the first error.

      switch (error.name) {
        case "required": {
          const property = error.argument;
          throw ApiResponse.parameterRequired(property);
        }
        case "pattern":
        case "format": {
          const message =
            error.stack.replace("instance.", 'Value "' + error.instance + '" for ') + ".";
          throw ApiResponse.invalidRequest(message);
        }
        default: {
          const message = error.stack.replace("instance.", "") + ".";
          throw ApiResponse.invalidRequest(message);
        }
      }
    }
  }

  // callsback with ApiResponse error if errors are found
  static validateToApiResponse<T extends object>(
    request: any,
    model: T,
    className?: OpenAPIDefinitionKey<T>,
  ): void {
    //Validate the schema.
    let results;

    // make sure we can dereference other definitions in the same file
    if (className) {
      const validator = new jsonSchema.Validator();
      Object.keys(model).forEach((definitionName) => {
        validator.addSchema(model[definitionName], definitionName);
      });
      results = validator.validate(request, {
        ...model[className],
        // Model (JSON schema object) should not have "definitions" property of its own
        definitions: model,
      });
    } else {
      results = schemaValidate(request, model);
    }

    SchemaValidator.formatValidationResponse(results.errors);
  }
}

export class RequestValidator<T extends object = object> {
  protected model: T;
  protected className?: OpenAPIDefinitionKey<T>;

  constructor(model: T, className?: OpenAPIDefinitionKey<T>) {
    this.model = model;
    if (className) {
      this.className = className;
    }
  }

  // Does the schema validation and throws the first
  // validation error it encounters, if any.
  // Uses the JSONSchema model passed into the constructor
  public validate(request: any): Promise<void> | void {
    const { className, model } = this;
    //Validate the schema.
    let results;

    // make sure we can dereference other definitions in the same file
    if (className) {
      const validator = new jsonSchema.Validator();
      results = validator.validate(request, {
        ...model[className],
        // Model (JSON schema object) should not have "definitions" property of its own
        definitions: model,
      });
    } else {
      results = schemaValidate(request, model);
    }

    //Errors will be returned in an array. We only want to return the first one for now.
    //Makes for cleaner error messages. We may want to return an array of validation errors
    //in the future.
    const error = results.errors?.[0];
    if (error) {
      if (error.name === "required") {
        const property = error.argument || error.property;
        throw ApiResponse.parameterRequired(property);
      } else if (error.name === "format") {
        const message =
          error.stack.replace("instance.", 'Value "' + error.instance + '" for ') + ".";
        throw ApiResponse.invalidRequest(message);
      } else {
        const message = error.stack.replace("instance.", "") + ".";
        throw ApiResponse.invalidRequest(message);
      }
    }
  }
}

export class AddressValidator extends RequestValidator {
  static Address = {
    type: "object",
    properties: {
      address: { type: "string", maxLength: 30 },
      address1: { type: ["string", "null"], maxLength: 30 },
      address2: { type: ["string", "null"], maxLength: 30 },
      city: { type: "string", maxLength: 60 },
      state: { type: "string", minLength: 2, maxLength: 2 },
      postalCode: { type: "string", maxLength: 80 },
      country: { type: "string", minLength: 2, maxLength: 3 },
    },
    required: ["city", "state", "country"],
  };

  constructor() {
    super(AddressValidator.Address);
  }
}

export class YearValidator {
  static isValid(value: string) {
    const valueInt = Number.parseInt(value, 10);
    if (Number.isNaN(valueInt)) return false;
    if (valueInt < 0 || valueInt > 9999) return false;

    return true;
  }
}

export class CountryValidator {
  static allowedCountries = ["US", "CA", "USA", "CAN", "PR"];

  static isValid(value: string) {
    if (!value) return false;
    const country = value.trim().toUpperCase();
    return CountryValidator.allowedCountries.includes(country);
  }
}
