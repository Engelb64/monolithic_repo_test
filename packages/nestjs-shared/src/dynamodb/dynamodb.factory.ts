import { DynamoDBClient, DynamoDBClientConfig } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamicModule, Global, Module } from "@nestjs/common";

import { DYNAMO_DB_DOCUMENT_CLIENT } from "../consts";

const marshallOptions = {
  convertEmptyValues: true,
  convertClassInstanceToMap: true,
};

const translateConfig = { marshallOptions };

@Global()
@Module({})
export class DynamoDbModule {
  static forRoot(options?: DynamoDBClientConfig): DynamicModule {
    return {
      module: DynamoDbModule,
      providers: [
        {
          provide: DYNAMO_DB_DOCUMENT_CLIENT,
          useFactory: () =>
            DynamoDBDocumentClient.from(
              new DynamoDBClient({ region: "us-west-2", ...options }),
              translateConfig,
            ),
        },
      ],
      exports: [DYNAMO_DB_DOCUMENT_CLIENT],
    };
  }
}
