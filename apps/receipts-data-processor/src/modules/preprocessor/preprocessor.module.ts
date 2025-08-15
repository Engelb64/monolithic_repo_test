import { Module } from "@nestjs/common";

// import { AppLogger } from "@core/nestjs-shared";

import { DynamoDBService } from "../dynamodb/dynamodb.service";
import { PreprocessorService } from "./preprocessor.service";

@Module({
  imports: [],
  controllers: [],
  providers: [PreprocessorService, DynamoDBService],
  exports: [PreprocessorService, DynamoDBService],
})
export class PreprocessorModule {}
