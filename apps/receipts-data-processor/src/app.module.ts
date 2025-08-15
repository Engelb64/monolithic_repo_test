import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { AppLoggerModule, SQSClientModule } from "@core/nestjs-shared";

import { RECEIPTS_GENERATOR_QUEUE } from "./consts";
import { DecisionModelService } from "./modules/decision-model.service";
import { DynamoDBModule } from "./modules/dynamodb/dynamodb.module";
import { DynamoDBService } from "./modules/dynamodb/dynamodb.service";
import { PreprocessorService } from "./modules/preprocessor/preprocessor.service";
import { SQSMessageHandlerModule } from "./modules/sqs-message-handler.module";
import { SQSMessageHandlerService } from "./modules/sqs-message-handler.service";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("receiptsDataProcessor"),
    DynamoDBModule,
    SQSClientModule.forRoot(RECEIPTS_GENERATOR_QUEUE),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    SQSMessageHandlerModule,
  ],
  providers: [SQSMessageHandlerService, DecisionModelService, DynamoDBService, PreprocessorService],
})
export class AppModule {}
