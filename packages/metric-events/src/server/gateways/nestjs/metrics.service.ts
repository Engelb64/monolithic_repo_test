import { Injectable } from "@nestjs/common";

import { Ampli as BaseMetricEventsClient } from "../../ampli/index";

@Injectable()
export class MetricsService extends BaseMetricEventsClient {}
