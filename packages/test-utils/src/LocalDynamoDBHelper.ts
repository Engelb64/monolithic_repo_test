import { DynamoDB, type AWSError } from "aws-sdk";
import type { ScanInput } from "aws-sdk/clients/dynamodb";
import _ from "lodash";

import { newID, Utils, type IContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

const LOCAL_DYNAMODB_ACCESS_KEY = "CenterID";
const LOCAL_DYNAMODB_SECRET_KEY = "C3nt3r1D";
const LOCAL_DYNAMODB_REGION = "local-env";
const LOCAL_DYNAMODB_ENDPOINT = "http://localhost:8000/";

export class LocalDynamoDBHelper {
  /** Keep travel of tables we've seen/created so they can be cleaned up automatically */
  private seenTables: Set<string>;
  /** This will be used to ensure that databases/tables created for this helper are unique and do not collide with other instances */
  private uniqueTestID: string;

  /**
   * @param serviceName The name of the service using this helper for its tests. Used to generate the uniqueTestID table-name suffix.
   */
  constructor(serviceName: string) {
    if (!serviceName) {
      throw new Error(
        "Please provide serviceName to LocalDynamoDBHelper so we can tag test-created tables appropriately.",
      );
    }
    this.uniqueTestID = `${serviceName}_tests_${newID()}`;
    this.seenTables = new Set();
  }

  /**
   * In this case, we use
   */
  public DBClientFactory = (): DynamoDBClient => {
    return new DynamoDBClient(
      {
        accessKeyId: LOCAL_DYNAMODB_ACCESS_KEY,
        secretAccessKey: LOCAL_DYNAMODB_SECRET_KEY,
        endpoint: LOCAL_DYNAMODB_ENDPOINT,
        region: LOCAL_DYNAMODB_REGION,
      },
      undefined,
      this.uniqueTestID,
    );
  };

  private DynamoDBFactory = (): DynamoDB => {
    return new DynamoDB({
      apiVersion: "2012-08-10",
      httpOptions: { timeout: 10000 },
      accessKeyId: LOCAL_DYNAMODB_ACCESS_KEY,
      secretAccessKey: LOCAL_DYNAMODB_SECRET_KEY,
      endpoint: LOCAL_DYNAMODB_ENDPOINT,
      region: LOCAL_DYNAMODB_REGION,
    });
  };

  // ctx is unused here but needed to meet the schema required for IDependencies

  public DocumentClientFactory = (_ctx: IContext): DynamoDB.DocumentClient => {
    const dynamoDB = this.DynamoDBFactory();
    return new DynamoDB.DocumentClient({
      service: dynamoDB,
      convertEmptyValues: true,
    });
  };

  // eslint-disable-next-line max-params
  public purgeTable = async (
    table: string,
    ctx: IContext,
    partitionKey = "ID",
    rangeKey?: string,
  ): Promise<void> => {
    const docClient = this.DocumentClientFactory(ctx);

    function buildKey(obj: any) {
      const key: any = {};
      key[partitionKey] = obj[partitionKey];
      if (rangeKey) {
        key[rangeKey] = obj[rangeKey];
      }

      return key;
    }

    const tableName = this.getTableName(table, ctx);
    let lastEvaluatedKey;
    const scanInput: ScanInput = {
      TableName: tableName,
    };
    do {
      scanInput.ExclusiveStartKey = lastEvaluatedKey;

      const scanOutput = await docClient.scan(scanInput).promise();

      if (scanOutput?.Items) {
        for (const item of scanOutput.Items) {
          await docClient
            .delete({
              TableName: tableName,
              Key: buildKey(item),
              ReturnValues: "NONE",
              ReturnConsumedCapacity: "NONE",
              ReturnItemCollectionMetrics: "NONE",
            })
            .promise();
        }
      }

      lastEvaluatedKey = scanOutput.LastEvaluatedKey;
    } while (lastEvaluatedKey != null);
  };

  public static async WaitForTableStatus(
    db: DynamoDB,
    tableDescription: DynamoDB.TableDescription,
    desiredTableStatus: DynamoDB.TableStatus,
  ): Promise<void> {
    const params: DynamoDB.DescribeTableInput = {
      TableName: tableDescription.TableName!,
    };

    const check = async (): Promise<boolean> => {
      try {
        const data = await db.describeTable(params).promise();
        await Utils.wait(100);
        return data?.Table?.TableStatus == desiredTableStatus;
      } catch (err) {
        const awsErr = err as AWSError;
        if (desiredTableStatus == "DELETED" && awsErr.code == "ResourceNotFoundException") {
          return true;
        }
      }
      return false;
    };

    const startTime = Date.now();
    for (let count = 1; count < 100; count++) {
      const duration = Date.now() - startTime;

      const achieved = await check();
      if (achieved) break;

      console.log(
        `try ${count} waiting ${duration}ms for table ${tableDescription.TableName} to reach status ${desiredTableStatus}....`,
      );
    }
  }

  /**
   * Wrapper around TearDown and Setup, usually to be called from the unit test setup() method.
   */
  public TearDownThenSetup = async (
    ctx: IContext,
    ...tableSchemas: DynamoDB.DocumentClient.CreateTableInput[]
  ): Promise<void> => {
    await this.TearDown(tableSchemas, ctx);
    await this.Setup(tableSchemas, ctx);
  };

  public async Setup(
    tableSchemas: DynamoDB.DocumentClient.CreateTableInput[],
    ctx: IContext,
  ): Promise<void> {
    const dynamoDB = this.DynamoDBFactory();
    for (const t of tableSchemas) {
      const tableName = this.getTableName(t.TableName, ctx);
      const params = { ...t, TableName: tableName };
      if (params.StreamSpecification?.StreamViewType) {
        params.StreamSpecification.StreamEnabled = true;
      }
      try {
        // Create the table and wait for the process to complete
        const data = await dynamoDB.createTable(params).promise();
        const tableDescription = data.TableDescription!;
        await LocalDynamoDBHelper.WaitForTableStatus(dynamoDB, tableDescription, "ACTIVE");
        this.seenTables.add(tableName);
      } catch (ex) {
        console.error(JSON.stringify(ex, null, 2));
      }
    }
  }

  private async deleteTables(tableNames: string[]): Promise<void> {
    const dynamoDB = this.DynamoDBFactory();
    for (const tableName of tableNames) {
      try {
        // Delete the table and then wait for the process to complete
        const data = await dynamoDB.deleteTable({ TableName: tableName }).promise();
        const tableDescription = data.TableDescription!;
        await LocalDynamoDBHelper.WaitForTableStatus(dynamoDB, tableDescription, "DELETED");
        this.seenTables.delete(tableName);
      } catch (ex) {
        if ((ex as { code: unknown }).code != "ResourceNotFoundException") {
          throw ex;
        }
      }
    }
  }

  public async TearDown(
    tableSchemas: DynamoDB.DocumentClient.CreateTableInput[],
    ctx: IContext,
  ): Promise<void> {
    const tableNames = tableSchemas.map((t) => this.getTableName(t.TableName, ctx));
    await this.deleteTables(tableNames);
  }

  /**
   * This method is meant to be called after ALL tests have run, to clean up any tables that
   * were not otherwise cleaned up. It mostly exists to prevent local developer docker instances
   * from consuming too much memory when dynamodb-local is run with `inMemory` set to true.
   */
  public async Cleanup() {
    await this.deleteTables([...this.seenTables]);
  }

  public getTableName(tableName: string | { ["Fn::Sub"]: string }, ctx: IContext): string {
    let name = _.isString(tableName) ? tableName : (_.get(tableName, "Fn::Sub") as string);
    // Currently not present in test data, but left here in case it shows up again
    // if (name.startsWith("$")) {
    //   name = name.slice(1);
    // }
    if (name.includes("${env}")) {
      name = name.replace("${env}", ctx.env);
    } else if (name.includes("${Env}")) {
      name = name.replace("${Env}", ctx.env);
    } else if (!name.endsWith(`_${ctx.env}`)) {
      // This mimics behavior in some instances like FeatureTogglesV2 where the table name is hard-coded
      // without an env tag but is expected to add it, anyway.
      name += `_${ctx.env}`;
    }
    // Make sure this suffix mimics the format of DynamoDBClient#getFullTableName
    return `${name}_${this.uniqueTestID}`;
  }
}
