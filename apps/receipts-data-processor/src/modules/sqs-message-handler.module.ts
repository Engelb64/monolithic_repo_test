import { Module } from "@nestjs/common";

import { DecisionModelService } from "./decision-model.service";
import { DynamoDBRepository } from "./dynamodb/dynamodb.repository";
import { DynamoDBService } from "./dynamodb/dynamodb.service";
import { PreprocessorService } from "./preprocessor/preprocessor.service";
import { SQSMessageHandlerService } from "./sqs-message-handler.service";

@Module({
  imports: [],
  controllers: [],
  providers: [
    SQSMessageHandlerService,
    DecisionModelService,
    DynamoDBService,
    PreprocessorService,
    DynamoDBRepository,
  ],
  exports: [
    SQSMessageHandlerService,
    DecisionModelService,
    DynamoDBService,
    PreprocessorService,
    DynamoDBRepository,
  ],
})
export class SQSMessageHandlerModule {}
