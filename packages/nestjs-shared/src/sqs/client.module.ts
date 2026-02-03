import { DynamicModule, Global, Module } from "@nestjs/common";

import { QUEUE_NAME } from "../consts";
import { SQSClientService } from "./client.service";

@Global()
@Module({})
export class SQSClientModule {
  static forRoot(queueName: QUEUE_NAME): DynamicModule {
    return {
      module: SQSClientModule,
      providers: [
        {
          provide: "SERVICE_NAME",
          useValue: queueName,
        },
        SQSClientService,
      ],
      exports: [SQSClientService],
    };
  }
}
