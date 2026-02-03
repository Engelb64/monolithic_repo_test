import * as aws from "@pulumi/aws";

import {
  CLOUD_RESOURCE_TYPE_DYNAMODB,
  DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS,
  DYNAMODB_METRIC_TYPE_USER_ERRORS,
  mergeMetrics,
  type CloudDashboardBuilder,
  type MetricConfig,
} from "../monitoring";
import {
  buildDynamoDbSystemErrorsAlarmConfig,
  buildDynamoDbUserErrorsAlarmConfig,
} from "../monitoring/alarms/dynamodb";

/**
 * Type for the billing mode of the DynamoDB table.
 */
export type BillingMode = typeof BILLING_MODE_PROVISIONED | typeof BILLING_MODE_PAY_PER_REQUEST;

/**
 * Type for the stream view type of the DynamoDB table.
 */
export type StreamViewType =
  | typeof STREAM_VIEW_TYPE_KEYS_ONLY
  | typeof STREAM_VIEW_TYPE_NEW_IMAGE
  | typeof STREAM_VIEW_TYPE_OLD_IMAGE
  | typeof STREAM_VIEW_TYPE_NEW_AND_OLD_IMAGES;

/**
 * Constant for the provisioned billing mode.
 */
export const BILLING_MODE_PROVISIONED = "PROVISIONED";
/**
 * Constant for the pay per request billing mode.
 */
export const BILLING_MODE_PAY_PER_REQUEST = "PAY_PER_REQUEST";

/**
 * Constant for the keys only stream view type.
 */
export const STREAM_VIEW_TYPE_KEYS_ONLY = "KEYS_ONLY";
/**
 * Constant for the new image stream view type.
 */
export const STREAM_VIEW_TYPE_NEW_IMAGE = "NEW_IMAGE";
/**
 * Constant for the old image stream view type.
 */
export const STREAM_VIEW_TYPE_OLD_IMAGE = "OLD_IMAGE";
/**
 * Constant for the new and old images stream view type.
 */
export const STREAM_VIEW_TYPE_NEW_AND_OLD_IMAGES = "NEW_AND_OLD_IMAGES";

const DEFAULT_HASH_KEY = "PK";
const DEFAULT_RANGE_KEY = "SK";
const DEFAULT_GSI_COUNT = 0;
const DEFAULT_STREAM_ENABLED = false;
const DEFAULT_READ_CAPACITY = 0;
const DEFAULT_WRITE_CAPACITY = 0;

/**
 * Type for the properties required to create a DynamoDB table.
 * @property {aws.Region} region - The AWS region. Required.
 * @property {string} accountId - The AWS account ID. Required.
 * @property {string} environment - The environment (ex. prod) Required.
 * @property {string} name - The name of the table (ex. bulkActionInfo) Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {boolean} streamEnabled - Whether the stream is enabled. Optional.
 * @property {StreamViewType} streamViewType - The stream view type. Optional.
 * @property {number} gsiCount - The number of global secondary indexes. Optional.
 * @property {string} hashKey - The hash key. Optional.
 * @property {string} rangeKey - The range key. Optional.
 * @property {string} billingMode - The billing mode. Optional.
 * @property {number} readCapacity - The read capacity. Optional.
 * @property {number} writeCapacity - The write capacity. Optional.
 * @property {CloudDashboardBuilder} cloudDashboardBuilder - The CloudDashboardBuilder instance to add Lambda to CloudDasboard. Optional.
 * @property {MetricConfig[]} [metrics] - Custom minitoring metrics configurations. (Optional)
 */
export type DynamoTableProps = {
  accountId: string;
  environment: string;
  name: string;
  region: aws.Region;
  serviceName: string;
  billingMode?: string;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  deletionProtectionEnabled?: boolean;
  gsiCount?: number;
  gsiProperties?: Record<number, Partial<aws.types.input.dynamodb.TableGlobalSecondaryIndex>>;
  hashKey?: string;
  metrics?: MetricConfig[];
  rangeKey?: string;
  readCapacity?: number;
  streamEnabled?: boolean;
  streamViewType?: StreamViewType;
  writeCapacity?: number;
};

/**
 * Type for the properties of a cloud DynamoDB table.
 * @property {aws.dynamodb.Table | aws.dynamodb.GetTableResult} table - The DynamoDB table. Required.
 * @property {string} name - The name of the table (ex. bulkActionInfo) Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} fullName - The full name of the table (ex. expenses-bulkActionInfo_prod) Required.
 * @property {string} shortName - The short name of the table (ex. expenses-bulkActionInfo) Required.
 * @property {string} environment - The environment (ex. prdd) Required.
 * @property {string} arn - The ARN of the table. Required.
 */
export type CloudDynamoTable = {
  arn: string;
  environment: string;
  fullName: string;
  name: string;
  serviceName: string;
  shortName: string;
  table: aws.dynamodb.Table | aws.dynamodb.GetTableResult;
  streamArn?: string | undefined;
};

type TBuildGSIsAndAttributesRet = {
  attributes: aws.types.input.dynamodb.TableAttribute[];
  globalSecondaryIndexes: aws.types.input.dynamodb.TableGlobalSecondaryIndex[];
};

export const getTable: (
  name: string,
  serviceName: string,
  region: aws.Region,
  accountId: string,
  environment: string,
) => Promise<CloudDynamoTable> = async (
  name: string,
  serviceName: string,
  region: aws.Region,
  accountId: string,
  environment: string,
  // eslint-disable-next-line max-params
) => {
  const shortName = `${serviceName}-${name}`;
  const fullName = `${shortName}_${environment}`;
  const arn = `arn:aws:dynamodb:${region}:${accountId}:table/${name}`;
  const table = await aws.dynamodb.getTable({ name });

  return { table, name, shortName, fullName, serviceName, environment, arn };
};

/**
 * Function to create a DynamoDB table.
 * @param {DynamoTableProps} props - The properties required to create the table. Required.
 * @returns {CloudDynamoTable} The cloud DynamoDB table.
 */
export function createDynamoTable(props: DynamoTableProps): CloudDynamoTable {
  const {
    name,
    serviceName,
    streamEnabled = DEFAULT_STREAM_ENABLED,
    streamViewType = STREAM_VIEW_TYPE_NEW_AND_OLD_IMAGES,
    gsiCount = DEFAULT_GSI_COUNT,
    hashKey = DEFAULT_HASH_KEY,
    rangeKey = DEFAULT_RANGE_KEY,
    billingMode = BILLING_MODE_PAY_PER_REQUEST,
    readCapacity = DEFAULT_READ_CAPACITY,
    writeCapacity = DEFAULT_WRITE_CAPACITY,
    deletionProtectionEnabled = false,
    environment,
    region,
    accountId,
    cloudDashboardBuilder,
    metrics,
    gsiProperties = {},
  } = props;

  const shortName = `${serviceName}-${name}`;
  const fullName = `${shortName}_${environment}`;
  const arn = `arn:aws:dynamodb:${region}:${accountId}:table/${fullName}`;

  const { globalSecondaryIndexes, attributes } = buildGSIsAndAttributes({
    hashKey,
    rangeKey,
    gsiCount,
    gsiProperties,
  });

  const table: aws.dynamodb.Table = new aws.dynamodb.Table(
    `${fullName}-table`,
    {
      deletionProtectionEnabled,
      globalSecondaryIndexes,
      attributes,
      hashKey,
      rangeKey,
      readCapacity,
      writeCapacity,
      streamEnabled,
      streamViewType,
      billingMode,
      name: fullName,
    },
    deletionProtectionEnabled
      ? {
          protect: true,
          retainOnDelete: true,
        }
      : undefined,
  );

  // If a CloudDashboardBuilder instance is provided, add the table to the CloudWatch dashboard.
  if (cloudDashboardBuilder) {
    const defaultDynamoDbAlarms: MetricConfig[] = [
      {
        metricType: DYNAMODB_METRIC_TYPE_USER_ERRORS,
        alarmConfig: buildDynamoDbUserErrorsAlarmConfig(environment, fullName),
      },
      {
        metricType: DYNAMODB_METRIC_TYPE_SYSTEM_ERRORS,
        alarmConfig: buildDynamoDbSystemErrorsAlarmConfig(environment, fullName),
      },
    ];

    cloudDashboardBuilder.addCloudResource({
      resourceType: CLOUD_RESOURCE_TYPE_DYNAMODB,
      resourceName: table.name,
      resource: table,
      metrics: mergeMetrics(defaultDynamoDbAlarms, metrics),
    });
  }

  return {
    table,
    name,
    shortName,
    fullName,
    serviceName,
    environment,
    arn,
  };
}

const buildGSIsAndAttributes = ({
  hashKey,
  rangeKey,
  gsiCount,
  gsiProperties,
}: Required<
  Pick<DynamoTableProps, "hashKey" | "rangeKey" | "gsiCount" | "gsiProperties">
>): TBuildGSIsAndAttributesRet => {
  const globalSecondaryIndexes: TBuildGSIsAndAttributesRet["globalSecondaryIndexes"] = [];
  const attributes = defaultAttributes(hashKey, rangeKey);

  const gsiPropertiesMaxKey = Math.max(...Object.keys(gsiProperties || {}).map(Number));

  if (gsiPropertiesMaxKey > gsiCount) throw new Error("gsiProperties keys do not match gsiCount");

  for (let num = 1; num <= gsiCount; num++) {
    const gsiConfig = {
      name: `GSI${num}`,
      hashKey: `GSI${num}-PK`,
      rangeKey: `GSI${num}-SK`,
      projectionType: "ALL",
      ...gsiProperties[num],
    };

    globalSecondaryIndexes.push(gsiConfig);

    attributes.push(
      {
        name: gsiConfig.hashKey,
        type: "S",
      },
      {
        name: gsiConfig.rangeKey,
        type: "S",
      },
    );
  }

  return { globalSecondaryIndexes, attributes };
};

const defaultAttributes = (
  hashKey: string,
  rangeKey: string,
): aws.types.input.dynamodb.TableAttribute[] => [
  {
    name: hashKey,
    type: "S",
  },
  {
    name: rangeKey,
    type: "S",
  },
];
