import { Ampli as BaseMetricEventsClient } from "../../ampli/index";
import { getMetricEventsEndpoint } from "../../utils";
import { LegacyTransportProvider } from "./transport";
import type { LegacyContext } from "./types";

export class MetricEventsClient extends BaseMetricEventsClient {
  private readonly transportProvider = new LegacyTransportProvider();

  private readonly apiKey: string;

  public constructor(apiKey?: string, ctx?: LegacyContext) {
    super();

    if (!apiKey) {
      throw new Error("Metric Events API key is required");
    }

    this.apiKey = apiKey;

    if (ctx) {
      this.setCtx(ctx);
    }
  }

  // Legacy lambda services call this method on each request to set the context.
  // We can't reference `@core/common` for the `IContext` type because it would result in a circular dependency.
  public setCtx(ctx: LegacyContext) {
    this.transportProvider.setCtx(ctx);

    if (!this.isLoaded) {
      this.load({
        client: {
          apiKey: this.apiKey,
          configuration: {
            transportProvider: this.transportProvider,
            serverUrl: getMetricEventsEndpoint(ctx.env),
          },
        },
      });
    }
  }
}
