/* eslint-disable @typescript-eslint/ban-ts-comment */
import {
  ReferenceObject,
  SchemaObject,
} from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { ZodDto, zodToOpenAPI } from "nestjs-zod";
import { ZodSchema, ZodTypeDef } from "zod";

const isSchemaObject = (input: SchemaObject | ReferenceObject): input is SchemaObject => {
  return !("$ref" in input);
};

const updateRequiredProp = (
  properties: SchemaObject["properties"],
  required: SchemaObject["required"],
) => {
  const requiredArray = Array.isArray(required) ? required : [];
  if (properties) {
    for (const [key, value] of Object.entries(properties)) {
      if (isSchemaObject(value) && value.type === "object") {
        updateRequiredProp(value.properties, value.required);
      }

      (value as Record<string, unknown>).required = requiredArray.includes(key);
    }
  }

  return properties;
};

// "createZodDto" from the library does not generate query parameters from DTO.
// This is a workaround found in https://github.com/BenLorantfy/nestjs-zod/issues/120
export function createZodDto<
  TOutput = unknown,
  TDef extends ZodTypeDef = ZodTypeDef,
  TInput = TOutput,
>(schema: ZodSchema<TOutput, TDef, TInput>) {
  class AugmentedZodDto {
    public static isZodDto = true;
    public static schema = schema;

    public static _OPENAPI_METADATA_FACTORY(): Record<string, unknown> | undefined {
      // @ts-ignore
      const schemaObject = zodToOpenAPI(this.schema);
      return updateRequiredProp(schemaObject.properties, schemaObject.required);
    }

    public static create(input: unknown) {
      return this.schema.parse(input);
    }
  }

  return AugmentedZodDto as unknown as ZodDto<TOutput, TDef, TInput>;
}
