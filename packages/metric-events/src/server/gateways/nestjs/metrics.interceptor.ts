import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import { delayWhen, from } from "rxjs";

import { MetricsService } from "./metrics.service";

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  public constructor(private readonly metricsService: MetricsService) {}

  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(delayWhen(() => from(this.metricsService.flush().promise)));
  }
}
