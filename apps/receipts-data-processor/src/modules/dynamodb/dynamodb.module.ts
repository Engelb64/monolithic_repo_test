import { Module } from "@nestjs/common";

import { DynamoDbModule } from "@core/nestjs-shared";

import { DynamoDBRepository } from "./dynamodb.repository";
import { DynamoDBService } from "./dynamodb.service";

@Module({
  imports: [DynamoDbModule.forRoot()],
  controllers: [],
  providers: [DynamoDBService, DynamoDBRepository],
  exports: [DynamoDBService, DynamoDBRepository],
})
export class DynamoDBModule {}
