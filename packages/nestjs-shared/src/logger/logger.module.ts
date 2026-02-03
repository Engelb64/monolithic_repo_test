import { DynamicModule, Global, Module } from "@nestjs/common";

import { AppLogger } from "./logger.service";

@Global()
@Module({})
export class AppLoggerModule {
  static forRoot(serviceName: string): DynamicModule {
    return {
      module: AppLoggerModule,
      providers: [
        {
          provide: "SERVICE_NAME",
          useValue: serviceName,
        },
        AppLogger,
      ],
      exports: [AppLogger],
    };
  }
}
