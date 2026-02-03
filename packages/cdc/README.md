# @core/cdc

This package provides types and methods related to CDC (Change Data Capture) from DynamoDB.

## CDC handlers

### DynamoDB

> [!TIP]
> See `cards` and `card-templates` services for examples.

- Ensure that streaming is enabled on the DynamoDB table you plan to track.
- Create a new lambda handler under `apps/{app}/src/handlers/cdc/cdc{TableName}/main.ts`
- If you only need basic functionality, you can use the `makeDynamoCDCHandler` method from this
  package to create a boilerplate handler that will save to the shared `cid-cdc-data-*` S3 bucket
  and publish changes to a FIFO SNS topic named `cdc-{tablename}-{env}.fifo`,
- Update pulumi code to set up:
  - SNS.fifo topic via `createCDCTopic()` in [`shared/src/cdc.ts`](../../pulumi/shared/src/cdc.ts)
    to avoid circular references from services that will subscribe to them.
  - CDC Lambda handler (described above)
  - `cdc-{tablename}-lambda-role-policy`
    - See an existing example for the permissions that should be granted.
  - `cdc-{tablename}-dynamo-eventsource` via `dbStreamEventStream()`

> [!IMPORTANT]
> Downstream handlers should ideally query the source of truth for the latest
> version of data. However, there are some cases where we will want to process
> events in order, and SNS.fifo is required to pass these events to SQS.fifo.

### MongoDB

To do: we have some mongodb triggers but none of them are handled as CDC handlers (yet).

## Subscribing to and handling CDC SNS events

- Create a new SQS subscription to the SNS.fifo for the table you need to monitor.
  - Optionally, filter on properties like `relevantEvents.*` to ignore irrelevant events.
    There is an example of this in [`pulumi/cards`](../../pulumi/cards/src/index.ts).
  - The SNS.fifo ARN will be available as an output from the `shared` pulumi project, e.g.
    ```typescript
    const { cdcCardsSNSTopic } = (await requireOutputValue<TSharedResourcesOutputs["cdc"]>(
      ProjectName.shared,
      "cdc",
    ))!;
    ```
- The event body will be formatted according to `CDCDynamoSNSEvent` from [`types.ts`](src/types.ts)
  and contain a selection of `relevantEvents.*` properties along with information to retrieve the
  full/raw stream event info from S3.
- Because there are often delays and parallel processes while processing data, it is best to assume
  the data in an event is already out of date, and always retrieve the latest version of the data
  by querying the service responsible for providing it.
