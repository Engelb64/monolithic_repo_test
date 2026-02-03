# @core/metric-events

Home of browser and server side clients for sending metric events. Current metrics provider
is [Amplitude](https://amplitude.com/).

## Generating clients

### Ampli CLI

Clients are generated using `ampli` CLI tool. To install it, run:

```bash
npm install -g @amplitude/ampli
```

Log in to your Amplitude account with `ampli login` to be able to generate clients.

### Usage

To generate browser client, run:

```bash
pnpm pull:browser
```

To generate server client, run:

```bash
pnpm pull:server
```

To generate all clients, run:

```bash
pnpm pull:all
```

### Branch switching

To switch between branches, run one of the `pull` commands with `-b` flag. For example, to switch to `main` branch:

```bash
pnpm pull:browser -b main
```

Please note, that the command for generating all clients does not work with `-b` flag.

## Browser client usage

Import the client through `@core/metric-events/browser` and use it according to Amplitude documentation.

## Server client usage

We provide 2 wrappers for the server client:

1. `@core/metric-events/src/server/gateways/legacy` - a wrapper that integrates with `IContext` for usage in our legacy
   lambda services.
2. `@core/metric-events/src/server/gateways/nestjs` - a wrapper that integrates with NestJS for usage in our new
   services.

## Legacy wrapper

### Setup

In the service, where you want to send metric events, you need to modify the root `lambda.ts` file to use the adapter.

1. Instantiate the adapter in the root `lambda.ts` file:

```typescript
import { MetricEventsClient } from "@core/metric-events/src/server/gateways/legacy";

const metricEvents = new MetricEventsClient(process.env.METRICS_API_KEY);
```

2. Add the adapter to `IDependencies` object:

```typescript
const dependencies: IDependencies = {
  metricEvents,
  // other dependencies
};
```

3. Flush metric events on each request in the `finally` block of the handler:

```typescript
export async function handler(event, context) {
  try {
    // handler code
  } finally {
    await metricEvents.flush().promise;
  }
}
```

### Usage

Access the client through `IContext`'s `params` object and invoke event functions on it.

## NestJS wrapper

### Setup

In the service, where you want to send metric events, you need to modify the root module:

Add the `MetricsModule` to the imports of the root module:

```typescript
import { MetricsModule } from "@core/metric-events/src/server/gateways/nestjs";

@Module({
  imports: [MetricsModule],
})
export class AppModule {}
```

This will provide the `MetricsService` to the whole application as well as set up a global interceptor that will flush
the events after each request.

### Usage

Inject `MetricsService` into your service and use it to send events.
