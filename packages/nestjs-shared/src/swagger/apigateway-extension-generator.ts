import type { OpenAPIObject } from "@nestjs/swagger";

// TODO: Move this to the Pulumi package.
/**
 * Adds API Gateway extensions to the Swagger document to support API Gateway integrations.
 *
 * @param document - The Swagger document to extend.
 * @returns The extended Swagger document.
 */
export const addAPIGatewayExtensions = (document: OpenAPIObject): OpenAPIObject => {
  Object.keys(document.paths).forEach((path: string) => {
    const currentPath = (document.paths as Record<string, object>)[path];
    if (!currentPath) {
      return;
    }
    Object.keys(currentPath).forEach((operation: string) => {
      const currentOperation = (currentPath as Record<string, object>)[operation];
      if (!currentOperation) {
        return;
      }
      if (currentOperation["tags"].includes("sqs")) {
        Object.assign(currentOperation, {
          "x-amazon-apigateway-integration": {
            type: "sqs",
          },
        });
      } else {
        Object.assign(currentOperation, {
          "x-amazon-apigateway-integration": {
            type: "generated automatically during deployment",
          },
        });
      }
    });
  });

  return document;
};
