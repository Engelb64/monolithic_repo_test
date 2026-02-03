# @core/pulumi

CID-Pulumi is a library for managing AWS resources that wraps the pulumi infrastructure as code tool. It contains modules that create groups of related resources and functions that apply permissions and subscriptions onto those resources.

Modules are wrappers around an AWS resource or a group of resources. A good example to consider is an AWS lambda. If you need a new lambda, you are very likely to also need a cloudwatch log group for that lambda. It will need permissions to push those logs to your log group. It will need to sit in the VPC's security group. Instead of setting all of that up for each lambda, you can call this library's `lambda.createCloudLambda` function. There are currently modules for Lambda, DynamoDB Tables, SNS Topics, and SQS Queues.

Once you have a lambda, you will probably need to set up more resources for it to do anything interesting. You may want to be able to read from a table or subscribe to a queue. These are handled using `CloudLambda`'s `attach` method and cid-pulumi's permissions/subscriptions helpers.

Consider an example where you want to have a lambda, a queue (and a deadletter queue to collect failures), and a database. The lambda should read from a queue and write to the database. This can be set up with the following cid-pulumi code.

```ts
  const envInfo = {
-    accountId: '563373298995',
-    region: 'us-west-2',
-    env: 'dev'
-  }
-
-  const myTable = dynamodb.createDynamoTable({ ...envInfo, name: 'my-table' });
-
-  const myQueue = sqs.sqs.createCloudQueue({ name: 'my-queue' });

  const lambda = lambda.createCloudLambda({
    ...envInfo,
    ...props, // other arguments from pulumi config
    name: 'my-lambda',
    handler: 'handler.handler',
    lambdaZipName: 'my-lambda-zip',
  }).attach(
    iam.lambdaDynamoDBPermission(myTable),
    sqs.lambdaQueueSubscription({queue: myQueue})
  )
```

There are many options for customization that will be described below. It is worth noting that each of these modules expose most of the underlying pulumi resources they create, so you can still perform custom pulumi operations after using these resources.

## Table of Contents

- [cid-pulumi](#cid-pulumi)
  - [Table of Contents](#table-of-contents)
  - [Publishing](#publishing)
  - [Modules](#modules)
    - [dynamodb](#dynamodb)
      - [`createDynamoTable`](#createdynamotable)
      - [`getTable`](#gettable)
    - [iam](#iam)
    - [lambda](#lambda)
      - [`useBaseLambdaResources`](#usebaselambdaresources)
      - [`createCloudLambda`](#createcloudlambda)
    - [sns](#sns)
      - [`createCloudTopic`](#createcloudtopic)
    - [sqs](#sqs)
      - [`createCloudQueue`](#createcloudqueue)
    - [Monitoring](#monitoring)
      - [`createCloudDashboard`](#createclouddashboard)
      - [`cloudDashboardBuilder`](#clouddashboardbuilder)
      - [CloudResourceConfig](#cloudresourceconfig)
      - [MetricConfig](#metricconfig)
      - [MetricAlarmConfig](#metricalarmconfig)
      - [FilterConfig](#filterconfig)
      - [LogAlarmConfig](#logalarmconfig)
  - [Integrations](#integrations)
    - [DynamoDB Stream](#dynamodb-stream)
      - [`dbStreamEventStream`](#dbstreameventstream)
      - [`lambdaDbStreamEventStream`](#lambdadbstreameventstream)
    - [SNS Topic](#sns-topic)
      - [`lambdaTopicSubscription`](#lambdatopicsubscription)
    - [SQS Queue](#sqs-queue)
      - [`lambdaQueueSubscription`](#lambdaqueuesubscription)
  - [Permissions](#permissions)
    - [DynamoDB](#dynamodb-1)
      - [`dynamoDBPermission`](#dynamodbpermission)
      - [`lambdaDynamoDBPermission`](#lambdadynamodbpermission)
    - [DynamoDB Stream](#dynamodb-stream-1)
      - [`dbStreamPermission`](#dbstreampermission)
      - [`lambdaDbStreamPermission`](#lambdadbstreampermission)
    - [SNS](#sns-1)
      - [`snsTopicPermission`](#snstopicpermission)
      - [`lambdaSnsTopicPermission`](#lambdasnstopicpermission)
    - [SQS](#sqs-1)
      - [`sqsQueuePermission`](#sqsqueuepermission)
      - [`lambdaSqsQueuePermission`](#lambdasqsqueuepermission)

## Publishing

See [`cloud-libs` README](https://github.com/touchstone-id/cloud-libs#Publishing)

## Modules

### dynamodb

The dynamodb module currently supports creating tables, getting tables, and subscribing to db stream. All permissions are automatically applied. Permissions modules are defined in the [iam module](#iam).

DynamoDB tables are created in order to support single table design principles. Hash Key and range key are always 'PK' and 'SK' and global secondary indexes are incremented from 'GS1PK'/'GSISK'. These can be optionally overridden.

#### `createDynamoTable`

To create a new dynamodb table, use the exported `createDynamoTable` function as below.

```ts
const myDynamoTable = dynamodb.createDynamoTable({
  name: "my-dynamo-table",
  accountID: "563373298995",
  region: "us-west-2",
  env: "dev",
});
```

Required arguments

- `name` - name of the table. environment will be appended automatically.
- `accountID` - AWS account ID.
- `region` - AWS region.
- `env` - environment (`prod`, `stage`, or `dev`).

Optional arguments

- `streamEnabled` - turn on DynamoDB stream.
- `streamViewType` - override the stream view type for DynamoDB Stream.
- `gsiCount` - the number of GSIs to create.
- `hashKey` - set the table's hash key.
- `rangeKey` - set the table's hash key.
- `billingMode` - table billing mode.
- `readCapacity` - table read capacity.
- `writeCapacity` - table write capacity.
- `cloudDashboardBuilder` - [CloudDashboardBuilder](#clouddashboardbuilder) instance to add DynamoDB Table to CloudDasboard.
- `metrics` - [MetricConfig](#metricconfig) custom minitoring metrics configurations for DynamoDB Table.

#### `getTable`

To get an existing dynamodb table from the pulumi stack, use the exported `getTable` function as below.

```ts
const myDynamoTable = dynamodb.getTable({
  name: "my-dynamo-table",
  accountID: "563373298995",
  region: "us-west-2",
  env: "dev",
});
```

### iam

The iam package contains no modules. It contains permissions helper functions. To learn more, see [Permissions](#permissions).

### lambda

This package contains two main functions `createCloudLambda` and `useBaseLambdaResources`. `createCloudLambda` creates only basic resources like logging configuration, while `useBaseLambdaResources` creates all of the resources necessary to build a new service or migrate an existing one. The distinction is that `useBaseLambdaResources` contains things like config table access and api gateway configuration that `createCloudLambda` does not.

#### `useBaseLambdaResources`

To create a new service, complete with the service lambda, API Gateway route, logging, access to common tables, and other resources, use the `useBaseLambdaResources` function. This is what is used to create the resources for all existing pulumified services.

```ts
const { lambda, lambdaRole, restApi } = useBaseLambdaResources({
  region,
  accountId,
  serviceName,
  env,
  swagger,
  configBucket,
  slotsCount,
  baseDomain,
  slotDomain,
  buildVersion,
  selectedSlots,
  assetsBucket,
  isStableDeploy,
  customLambdaParams,
  customApiParams,
});
```

#### `createCloudLambda`

To create a new lambda, with logging configuration, VPC security group configuration, and s3 code uploading, use `createCloudLambda`.

```ts
const myLambda = lambda.createCloudLambda({
  accountId: '563373298995',
  region: 'us-west-2',
  env: 'dev',
  name: 'my-lambda',
  serviceName: 'expenses',
  configBucket, // from pulumi config
  buildVersion, // from pulumi config
  selectedSlots: ['f6'],
  slotsCount: 24; // from pulumi config
  assetsBucket, // from pulumi config
  handler: 'handler.handler',
  lambdaZipName: 'lambda.zip',
  isStableDeploy: false; // only if stage-stable-develop
})
```

Required arguments

- `name` - name of the table. environment will be appended automatically
- `accountID` - AWS account ID
- `region` - AWS region
- `env` - environment (`prod`, `stage`, or `dev`)
- `serviceName` - name of the service housing the lambda
- `configBucket` - config bucket (from pulumi config)
- `buildVersion` - build version (from pulumi config)
- `selectedSlots` - slots selected to deploy new alias / code to
- `slotsCount` - number of slots in the environment (from pulumi config)
- `assetsBucket` - assets bucket (from pulumi config)
- `handler` - name of lambda handler
- `lambdaZipName` - name of zip file to upload

Optional arguments

- `isStableDeploy` - set to true if stage-stable and develop branch.
- `memorySize` - adjust lambda memory size. Defaults to 1GB.
- `timeout` - adjust lambda timeout. Defaults to 5 minutes.
- `envVars` - set env vars for lambda.
- `runtime` - set runtime for lambda. Defaults to node14.x.
- `s3BucketObjectRef` - s3 bucket object reference. If null, new one will be created. Use if creating multiple lambdas in a service.
- `cloudDashboardBuilder` - [CloudDashboardBuilder](#clouddashboardbuilder) instance to add Lambda Function to CloudDasboard.
- `metrics` - [MetricConfig](#metricconfig) custom minitoring metrics configurations for Lambda Function.
- `logAlarms` - [LogAlarmConfig](#logalarmconfig) alarms based on log metric filters for Lambda Function.

### sns

#### `createCloudTopic`

To create a new sns topic, use `createCloudTopic`. Topics are simple to create, so you might wonder why a topic module is needed. One thing you might find working with pulumi is that many times you will want to use a newly created resource's arn, for example, but you get a value of type `Output` instead of just a `string`. These are meant to resolve later, but can be harder to work with. A `CloudTopic` instance, as with other pulumi modules, will store these key values so you can have string values to work with, while exposing the underlying resource as well.

```ts
const myTopic = sns.createCloudTopic({
  name: "my-entity-created",
  accountID: "563373298995",
  region: "us-west-2",
  env: "dev",
  description: "topic for newly created instances of my-entity",
});
```

Required arguments

- `name` - name of the topic. environment will be appended automatically
- `accountID` - AWS account ID
- `region` - AWS region
- `env` - environment (`prod`, `stage`, or `dev`)

Optional arguments

- `description` - set the display name of the topic. Defaults to the `name`.

### sqs

#### `createCloudQueue`

To create a new SQS queue, use `createCloudQueue`. This function creates a queue, a deadletter queue, and subscribes the queue to a topic, if one is given. The deadletter queue can optionally be skipped as well, but it is created by default.

```ts
const myQueue = sqs.createCloudQueue({ name: "my-queue", env: "dev" });
```

Required arguments

- `name` - name of the queue.

Optional arguments

- `skipDlq` - set to true if you do not want a deadletter queue created
- `dlqProps` - dlq configuration properties.
- `dlqProps.retryCount` - number of times a queue subscriber should retry before sending to the deadletter queue. Defaults to 5.
- `topic` - SNS topic for queue to receive events from.
- `cloudDashboardBuilder` - [CloudDashboardBuilder](#clouddashboardbuilder) instance to add SQS Queue to CloudDasboard.
- `metrics` - [MetricConfig](#metricconfig) custom minitoring metrics configurations for SQS Queue.

### Monitoring

The Monitoring Module is specifically tailored for AWS infrastructure, enabling developers and operators to harness the full power of CloudWatch. It simplifies the creation and management of CloudWatch dashboards, widgets, metric alarms, and log filter alarms. With built-in default widget configurations for a wide range of AWS resources, this module takes the guesswork out of monitoring setup. Furthermore, for those seeking a more customized experience, there's flexibility to adjust the defaults or introduce new configurations seamlessly. Whether you're looking to have an at-a-glance overview of your AWS resources or set up intricate alerting mechanisms, the Monitoring Module has got you covered.

Monitoring Module Features:

1. `CloudWatch Dashboards`: Dynamically create and manage dashboards with a consistent and unified layout. This provides a harmonized and consolidated view of the health and performance of AWS resources, enhancing readability and ease of monitoring.
2. `Widgets`: Delve deep into specific metrics or groups of metrics using customizable widgets. The module supports a broad spectrum of widget types, ensuring diverse visualization options.
3. `Metric Alarms`: Establish thresholds on metrics and receive real-time alerts. This capability allows swift responses to any infrastructural anomalies.
4. `Log Filters Alarms`: Keep a keen eye on specific log patterns. With this feature, alarms can be crafted based on distinct log patterns, ensuring critical log events are always highlighted.
5. `Pre-configured Widgets for Supported Cloud Resources`: Easily integrate any supported Cloud Resource into the monitoring system using the cid-pulumi module. If no specific metrics or widgets configurations are provided, the module automatically uses default configurations that adhere to best practices, ensuring optimal monitoring without manual setup.
6. `Customizable Configurations`: Recognizing the uniqueness of each infrastructure, this module offers the flexibility to modify default configurations. These custom configurations can then be integrated into the dashboard, ensuring that the monitoring setup precisely mirrors specific needs.

The Monitoring Module offers two distinct approaches to create CloudWatch Dashboards, ensuring flexibility and convenience based on your requirements.

- **Direct Configuration with `createCloudDashboard` Function:**

  `Description`: This approach allows you to pass the entire dashboard configuration as an object directly to the createCloudDashboard function. It's a one-shot method where all necessary configurations are defined upfront.</br>

  `Best Used When`: You already have a predefined configuration object. You want a straightforward, singular function call to set up the dashboard. There's no need for incremental additions or updates to the dashboard configuration.

- **Iterative Construction with `CloudDashboardBuilder` Type:**

  `Description`: This method is more iterative, allowing you to construct the dashboard configuration step by step using the CloudDashboardBuilder type. It provides more granularity and flexibility in the setup process.

  `Best Used When`: The dashboard configuration is dynamic or being built up over time. You want the flexibility to modify, add, or remove configurations iteratively. The process of constructing the dashboard is spread across different parts of the code or modules.

By offering these two methods, the Monitoring Module ensures you can easily integrate CloudWatch Dashboards into your infrastructure in a way that aligns best with your setup process and organizational needs.

#### `createCloudDashboard`

To create a Cloud Dashboard for a specific Lambda Function, DynamoDB Table, and SQS Queue, if manual configuration of metrics and alarms isn't required. This function seamlessly integrates the module's default settings for metrics and alarms.

```ts
const myDashboard = monitoring.createCloudDashboard({
  name: "my-dashboard",
  region: "us-west-2",
  accountId: "563373298995",
  env: "dev",
  resources: [
    {
      resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
      resourceName: "my-lambda",
      resource: myLambda,
    },
    {
      resourceType: CLOUD_RESOURCE_TYPE_DYNAMODB,
      resourceName: "my-table",
      resource: myTable,
    },
    {
      resourceType: CLOUD_RESOURCE_TYPE_SQS,
      resourceName: "my-queue",
      resource: myQueue,
    },
  ],
});
```

Create a Cloud Dashboard for a specific Lambda Function, manually configuring the `INVOCATIONS` metric and its associated alarm.

```ts
const myDashboard = monitoring.createCloudDashboard({
  name: "my-dashboard",
  region: "us-west-2",
  accountId: "563373298995",
  env: "dev",
  resources: [
    {
      resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
      resourceName: "my-lambda",
      resource: myLambda,
      metrics: [
        {
          metricType: LAMBDA_METRIC_TYPE_INVOCATIONS,
          period: 60,
          statistic: "Maximum",
          alarmConfig: {
            name: "my-lambda-alarm",
            alarmActions: [myTopic],
            threshold: 100,
            evaluationPeriods: 1,
          },
        },
      ],
    },
  ],
});
```

To create a CloudWatch dashboard for a specific Lambda Function and DynamoDB Table, manually configuring the alarm based on a log metric filter.

```ts
const myDashboard = monitoring.createCloudDashboard({
  name: "my-dashboard",
  region: "us-west-2",
  accountId: "563373298995",
  env: "dev",
  resources: [
    {
      resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
      resourceName: "my-lambda",
      resource: myLambda,
    },
    {
      resourceType: CLOUD_RESOURCE_TYPE_DYNAMODB,
      resourceName: "my-table",
      resource: myTable,
    },
  ],
  logAlarms: [
    {
      filterConfig: {
        name: "my-log-filter",
        pattern: "ERROR",
        metricTransformation: {
          name: "my-metric-name",
          namespace: "my-namespace",
          value: "1",
          defaultValue: "0",
        },
      },
      alarmConfig: {
        name: "my-log-alarm",
        evaluationPeriods: 3,
        threshold: 10,
        alarmActions: [myTopic],
      },
    },
  ],
});
```

Create a CloudWatch dashboard for a specific Lambda Function and DynamoDB Table, and manually configure an additional alarm based on a metric that's not included in the dashboard.

```ts
const myDashboard = monitoring.createCloudDashboard({
  name: "my-dashboard",
  region: "us-west-2",
  accountId: "563373298995",
  env: "dev",
  resources: [
    {
      resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
      resourceName: "my-lambda",
      resource: myLambda,
    },
    {
      resourceType: CLOUD_RESOURCE_TYPE_DYNAMODB,
      resourceName: "my-table",
      resource: myTable,
    },
  ],
  metricAlarms: [
    {
      name: "my-log-alarm",
      statistic: "Sum",
      comparisonOperator: "GreaterThanOrEqualToThreshold",
      evaluationPeriods: 1,
      threshold: 10,
      alarmActions: [myTopic],
    },
  ],
});
```

Required arguments

- `name` - The name of the CloudWatch dashboard.
- `region` - The AWS region where resources are deployed.
- `accountId` - The AWS account id where resources are deployed.
- `env` - The environment for the CloudWatch dashboard.
- `resources` - [ResourceConfig](#cloudresourceconfig) for Cloud resources along with their optional metrics and alarm configurations, to be monitored on the dashboard.

Optional arguments

- `metricAlarms` - [AlarmConfig](#metricalarmconfig) for additional alarms for the metrics not included in the dashboard.
- `logAlarms` - [LogAlarmConfig](#logalarmconfig) for alarms based on log metric filters.

#### `cloudDashboardBuilder`

`initCloudDashboardBuilder`

This method initializes an instance of the builder, setting the foundation for the seamless creation and configuration of the Cloud Dashboard.

```ts
const myDashboardBuilder = monitoring.initCloudDashboardBuilder(
  name: 'my-dashboard',
  region: 'us-west-2',
  accountId: '563373298995',
  env: 'dev',
);
```

Required arguments

- `name` - The name of the CloudWatch dashboard.
- `region` - The AWS region where resources are deployed.
- `accountId` - The AWS account id where resources are deployed.
- `env` - The environment for the CloudWatch dashboard.

`cloudDashboardBuilder.addCloudResource`

To add specific Lambda Functions and a DynamoDB Table to the dashboard, if manual configuration of metrics and alarms isn't required. The builder seamlessly integrates the module's default settings for metrics and alarms.

```ts
// Add the Lambda Function to the CloudWatch dashboard.
cloudDashboardBuilder.addCloudResource({
  resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
  resourceName: "my-lambda-a",
  resource: myLambdaA,
});

// Add the DynamoDB Table to the CloudWatch dashboard.
cloudDashboardBuilder.addCloudResource({
  resourceType: CLOUD_RESOURCE_TYPE_DYNAMODB,
  resourceName: "my-table",
  resource: myTable,
});

// Add one more Lambda Function to the CloudWatch dashboard.
cloudDashboardBuilder.addCloudResource({
  resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
  resourceName: "my-lambda-b",
  resource: myLambdaB,
});
```

To add specific Lambda Function to the dashboard, manually configuring the `INVOCATIONS` metric and its associated alarm.

```ts
// Add the Lambda Function to the CloudWatch dashboard.
cloudDashboardBuilder.addCloudResource({
  resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
  resourceName: "my-lambda",
  resource: myLambda,
  metrics: [
    {
      metricType: LAMBDA_METRIC_TYPE_INVOCATIONS,
      period: 60,
      statistic: "Maximum",
      alarmConfig: {
        name: "my-lambda-alarm",
        alarmActions: [myTopic],
        threshold: 100,
        evaluationPeriods: 1,
      },
    },
  ],
});
```

- `resource` - [ResourceConfig](#cloudresourceconfig) for the Cloud resource along with the optional metrics and alarm configurations, to be monitored on the dashboard.

`cloudDashboardBuilder.addLogAlarm`

To add specific log alarm based on log metric filters to the dashboard.

```ts
// Add a log alarm configuration, based on log metric filter.
cloudDashboardBuilder.addLogAlarm({
  filterConfig: {
    name: "my-log-filter",
    pattern: "ERROR",
    metricTransformation: {
      name: "my-metric-name",
      namespace: "my-metric-namespace",
      value: "1",
      defaultValue: "0",
    },
  },
  alarmConfig: {
    name: "my-log-alarm",
    alarmActions: [myTopic],
    evaluationPeriods: 3,
    threshold: 10,
  },
});
```

Required arguments

- `logAlarm` - [LogAlarmConfig](#logalarmconfig) for creating an alarm based on a log metric filter.

`cloudDashboardBuilder.addMetricAlarm`

To add an additional metric alarm for metrics not present on the dashboard resources. This method is especially useful for adding alarms related to resources not included in the dashboard or for metrics unavailable for the currently added resources.

```ts
// Add an metric alarm configuration for metrics other than on the dashboard.
cloudDashboardBuilder.addMetricAlarm({
  name: "my-log-alarm",
  alarmActions: [myTopic],
  statistic: "Sum",
  comparisonOperator: "GreaterThanOrEqualToThreshold",
  evaluationPeriods: 1,
  threshold: 10,
});
```

Required arguments

- `metricAlarm` - [AlarmConfig](#metricalarmconfig) for creating an alarm for the provided log metric filter.

`cloudDashboardBuilder.build`

To finalize the configuration process by creating and returning a CloudDashboard based on the accumulated data provided to the builder.

```ts
const myDashboard = cloudDashboardBuilder.build();
```

#### CloudResourceConfig

Required arguments

- `resourceType` - Type of AWS resource (e.g., Lambda, SQS, etc.)
- `resourceName` - Human-readable name of the resource for labeling.
- `resource` - AWS resource instance of the specififed type (e.g aws.lambda.Function, aws.sqs.Queue, etc.)

Optional arguments

- `metrics` - [MetricConfig](#metricconfig) for custom configurations for the resource-specific metrics.

#### MetricConfig

Required arguments

- `metricType` - Type of the metric (based on AWS pre-defined metric names).

Optional arguments

- `alarmConfig` - [AlarmConfig](#metricalarmconfig) for creating an alarm for the provided metric type.
- `dimensions` - The new dimension for this metric.
- `period` - The new period in seconds over which the specified `stat` is applied.
- `statistic` - The new statistic to apply to the alarm's associated metric.
- `extendedStatistic` - The new percentile statistic for the metric associated with the alarm.
- `unit` - The new unit for this metric.
- `color` - The six-digit HTML hex color code to be used for this metric.
- `label` - The label to display for this metric in the graph legend.
- `visible` - Set this to true to have the metric appear in the graph, or false to have it be hidden.

#### MetricAlarmConfig

Required arguments

- `name` - The name of the alarm. This name is required to uniquely identity resource in AWS.
- `comparisonOperator` - The arithmetic operation to use when comparing the specified Statistic and Threshold. The specified Statistic value is used as the first operand. Either of the following is supported: `GreaterThanOrEqualToThreshold`, `GreaterThanThreshold`, `LessThanThreshold`, `LessThanOrEqualToThreshold`. Additionally, the values `LessThanLowerOrGreaterThanUpperThreshold`, `LessThanLowerThreshold`, and `GreaterThanUpperThreshold` are used only for alarms based on anomaly detection models.
- `evaluationPeriods` - The number of periods over which data is compared to the specified threshold.

Optional arguments

- `actionsEnabled` - Indicates whether or not actions should be executed during any changes to the alarm's state. Defaults to `true`.
- `alarmActions` - The list of actions to execute when this alarm transitions into an ALARM state from any other state. Each action is specified as an Amazon Resource Name (ARN).
- `alarmDescription` - The description for the alarm.
- `datapointsToAlarm` - The number of datapoints that must be breaching to trigger the alarm.
- `dimensions` - The dimensions for the alarm's associated metric. For the list of available dimensions see the AWS documentation [here](http://docs.aws.amazon.com/AmazonCloudWatch/latest/DeveloperGuide/CW_Support_For_AWS.html).
- `extendedStatistic` - The percentile statistic for the metric associated with the alarm. Specify a value between p0.0 and p100.
- `metricName` - The name for the alarm's associated metric. See docs for [supported metrics](https://docs.aws.amazon.com/AmazonCloudWatch/latest/DeveloperGuide/CW_Support_For_AWS.html).
- `namespace` - The namespace for the alarm's associated metric. See docs for the [list of namespaces](https://docs.aws.amazon.com/AmazonCloudWatch/latest/DeveloperGuide/aws-namespaces.html).
- `period` - The period in seconds over which the specified `statistic` is applied.
- `statistic` - A map of tags to assign to the resource. .If configured with a provider `defaultTags` configuration block present, tags with matching keys will overwrite those defined at the provider-level.
- `tags` - A map of tags to assign to the resource. .If configured with a provider `defaultTags` configuration block present, tags with matching keys will overwrite those defined at the provider-level.
- `threshold` - The value against which the specified statistic is compared. This parameter is required for alarms based on static thresholds, but should not be used for alarms based on anomaly detection models.
- `unit` - The unit for the alarm's associated metric.

#### FilterConfig

Required arguments

- `name` - The name for the metric filter. This name is required to uniquely identity resource in AWS.
- `logGroupName` - The name of the log group to associate the metric filter with.
- `metricTransformation` - A block defining collection of information needed to define how metric data gets emitted.
- `pattern` - A valid [CloudWatch Logs filter pattern](https://docs.aws.amazon.com/AmazonCloudWatch/latest/DeveloperGuide/FilterAndPatternSyntax.html) for extracting metric data out of ingested log events.

#### LogAlarmConfig

Required arguments

- `filterConfig` - [FilterConfig](#filterconfig) for the log metric filter.
- `alarmConfig` - [AlarmConfig](#metricalarmconfig) for creating an alarm for the provided log metric filter.

## Integrations

Integrations are used to connect AWS resources together. They can be used to trigger a lambda from a SQS Queue, SNS Topic, or DynamoDB Stream.

Integrations that work with `CloudLambda` (These functions are always prefixed with `lambda`.) will automatically apply the necessary permissions for the integration to work.

### DynamoDB Stream

#### `dbStreamEventStream`

To create an event source mapping for a lambda to read from DynamoDB Stream, use `dbStreamEventStream`. Use this function when you are _not_ working with Cloud Resources.

```ts
const eventSourceMapping = dynamodb.dbStreamEventStream({ mappingName, tableStreamArn, lambdaArn });
```

Required arguments

- `mappingName` - name of the event source mapping.
- `tableStreamArn` - stream arn of the DynamoDB table.
- `lambdaArn` - arn of the lambda to read from the table.

Optional arguments

- `startingPosition` - starting position for the DynamoDB Stream. Defaults to LATEST.
- `bisectBatchOnFunctionError` - whether to bisect the batch on lambda function error. Defaults to true.

#### `lambdaDbStreamEventStream`

To create an event source mapping for a lambda to read from DynamoDB Stream, use `lambdaDbStreamEventStream`. Use this function when you are working with Cloud Resources.

```ts
lambda.attach(dynamodb.lambdaDbStreamEventStream({ table }));
```

Required arguments

- `table` - The CloudDynamoTable

Optional arguments

- `startingPosition` - starting position for the DynamoDB Stream. Defaults to LATEST.
- `bisectBatchOnFunctionError` - whether to bisect the batch on lambda function error. Defaults to true.

### SNS Topic

#### `lambdaTopicSubscription`

To create a subscription to an SNS Topic, use `topicSubscription`.

```ts
const subscription = sqs.topicSubscription({ topic, subscriptionName });
```

Required arguments

- `topic` - the `CloudTopic` to which access is granted to.
- `subscriptionName` - the name of the new topic subscription.
- `arn` - the arn of the resource to subscribe to the topic.
- `protocol` - the protocol of the type of the resource being subscribed to the topic.

### SQS Queue

#### `lambdaQueueSubscription`

To create a subscription for a lambda to read from an SQS Queue, use `lambdaQueueSubscription`.

```ts
const subscription = lambda.attach(sqs.lambdaQueueSubscription({ queue }));
```

Required arguments

- `queue` - the `CloudQueue` to which access is granted to.

Optional arguments

- `filterPolicy` - the filter policy for the subscription. Defaults to no filter.
- `rawMessageDelivery` - whether to enable raw message delivery. Defaults to false.

## Permissions

The following functions can be used to create IAM permissions. For each module, there is an exported function for creating the permission with more raw imports and a function for applying permissions specifically to a lambda (meant to be used with `CloudLambda`'s `apply` method).

### DynamoDB

#### `dynamoDBPermission`

To add dynamoDB Permissions to a role, use `dynamoDBPermission`.

```ts
const policy = iam.dynamoDBPermission({ table, role, policyName });
```

Required arguments

- `table` - the `CloudDynamoTable` to which access is granted to.
- `role` - the `aws.iam.Role` the new policy should be attached to.
- `policyName` - the name of the new policy.

Optional arguments

- `actions` - The actions to allow in the policy. Can be strings like 'dynamodb:GetItem' or use the module's constants, like `iam.DB_ACTION_READ`.

#### `lambdaDynamoDBPermission`

To add dynamoDB Permissions to a role for a particular lambda, use `lambdaDynamoDBPermission`.

```ts
lambda.attach(iam.lambdaDynamoDBPermission({ table }));
```

Required arguments

- `table` - the `CloudDynamoTable` to which access is granted to.

Optional arguments

- `actions` - The actions to allow in the policy. Can be strings like 'dynamodb:GetItem' or use the module's constants, like `iam.DB_ACTION_READ`.

### DynamoDB Stream

#### `dbStreamPermission`

To add DynamoDb Stream permissions to a role, use `dbStreamPermission`.

```ts
const policy = iam.dbStreamPermission({ table, role, policyName });
```

Required arguments

- `table` - the `CloudDynamoTable` to which access is granted to.
- `role` - the `aws.iam.Role` the new policy should be attached to.
- `policyName` - the name of the new policy.

#### `lambdaDbStreamPermission`

To add dynamoDB Permissions to a role for a particular lambda, use `lambdaDbStreamPermission`.

```ts
lambda.attach(iam.lambdaDbStreamPermission({ table }));
```

Required arguments

- `table` - the `CloudDynamoTable` to which access is granted to.

### SNS

#### `snsTopicPermission`

To add SNS Permissions to a role, use `snsTopicPermission`. Can be used to add permissions for subscribing or sending messages to a topic.

```ts
const policy = iam.snsTopicPermission({
  topic,
  role,
  policyName,
  actions: [iam.SNS_ACTION_SUBSCRIBE],
});
```

Required arguments

- `topic` - the `CloudTopic` to which access is granted to.
- `role` - the `aws.iam.Role` the new policy should be attached to.
- `policyName` - the name of the new policy.
- `actions` - The actions to allow in the policy. Can be strings like 'sns:Subscribe' or use the module's constants, like `iam.SNS_ACTION_SUBSCRIBE`.

#### `lambdaSnsTopicPermission`

To add SNS Permissions to a role for a particular lambda, use `lambdaSnsTopicPermission`.

```ts
lambda.attach(iam.lambdaSnsTopicPermission({ topic, actions: [iam.SNS_ACTION_PUBLISH] }));
```

Required arguments

- `topic` - the `CloudTopic` to which access is granted to.
- `actions` - The actions to allow in the policy. Can be strings like 'sns:Subscribe' or use the module's constants, like `iam.SNS_ACTION_SUBSCRIBE`.

### SQS

#### `sqsQueuePermission`

To add SQS Permissions to a role, use `sqsQueuePermission`. Can be used to add permissions for subscribing to a queue.

```ts
const policy = iam.sqsQueuePermission({
  topic,
  role,
  policyName,
  actions: [iam.SNS_ACTION_SUBSCRIBE],
});
```

Required arguments

- `queue` - the `CloudQueue` to which access is granted to.
- `role` - the `aws.iam.Role` the new policy should be attached to.
- `policyName` - the name of the new policy.

Optional arguments

- `actions` - The actions to allow in the policy. Can be strings like 'sqs:ReceiveMessage' or use the module's constants, like `iam.SQS_ACTION_RECEIVE_MESSAGE`. Defaults to all required permissions to subscribe to a queue.

#### `lambdaSqsQueuePermission`

To add SQS Permissions to a role for a particular lambda, use `lambdaSqsQueuePermission`.

```ts
lambda.attach(iam.lambdaSqsQueuePermission({ queue }));
```

Required arguments

- `queue` - the `CloudQueue` to which access is granted to.

Optional arguments

- `actions` - The actions to allow in the policy. Can be strings like 'sqs:ReceiveMessage' or use the module's constants, like `iam.SQS_ACTION_RECEIVE_MESSAGE`. Defaults to all required permissions to subscribe to a queue.
