import type { DynamoDB } from "aws-sdk";

import { AWSUtils, CIDError, Constraints, type ConstraintsData, type IContext } from "@core/common";

import {
  SortDirection,
  type IAttributeMap,
  type IDBClient,
  type IDBReadOptions,
  type IWriteItem,
  type IWriteTransactionBuilder,
} from "./types";
import { WriteTransactionBuilder } from "./WriteTransactionBuilder";

const NESTED_DELIMITER = ".";

/**
 * The maximum number of operands for the IN comparator is 100.
 * See: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ServiceQuotas.html#limits-expression-parameters
 *
 * Note: exported only so it can be used by unit tests
 */
export const IN_OPERATOR_MAX_VALUES = 100;

type DBEnvType = "dev" | "stage" | "prod";

const dbEnvMap: Record<string, DBEnvType> = {
  prod: "prod",
  beta: "prod",
  stage: "stage",
};

/**
 * Attempts to identify all variations of retryable errors from DynamoDB. Downstream
 * code should call this method, but some legacy code may still check for the
 * rewritten code==ConditionalCheckFailedException.
 */
export function isRetryableError(
  err: any,
  { retryableIndices }: { retryableIndices?: number[] } = {},
): boolean {
  switch (err?.code) {
    case "ConditionalCheckFailedException":
    case "TransactionConflictException":
      return true;
    case "TransactionCanceledException":
      {
        const offset = err.message?.indexOf("[") || 0;
        if (err.message && offset >= 0) {
          let specificErrors = err.message
            .slice(offset + 1, err.message.indexOf("]", offset))
            .split(/,\s*/);
          if (retryableIndices != null) {
            specificErrors = specificErrors.filter((_, i) => retryableIndices.includes(i));
          }
          if (
            specificErrors.includes("ConditionalCheckFailed") ||
            specificErrors.includes("TransactionConflict")
          ) {
            return true;
          }
        }
      }
      break;
  }
  return false;
}

const groupNestedExpression = (expression: string): string => {
  const hasNestedCondition = expression.includes("and") || expression.includes("or");
  return hasNestedCondition ? `(${expression})` : expression;
};

export class DynamoDBClient implements IDBClient {
  private options: DynamoDB.ClientConfiguration | undefined;
  // @ts-expect-error TS2564
  private ctx: IContext;
  // @ts-expect-error TS2564
  private env: DBEnvType;
  // @ts-expect-error TS2564
  private dc: DynamoDB.DocumentClient;

  /** An optional unique key added to table names as a suffix to prevent interactions between tests. */
  private uniqueTestID: string | undefined;

  public constructor(
    options?: DynamoDB.ClientConfiguration,
    ctx?: IContext,
    uniqueTestID?: string,
  ) {
    this.options = options;
    this.uniqueTestID = uniqueTestID;
    if (ctx) this.setCtx(ctx);
  }

  public setCtx(ctx: IContext) {
    this.ctx = ctx;
    this.env = dbEnvMap[ctx.env.toLowerCase()] || "dev";

    this.dc = AWSUtils.createDynamoDB(this.ctx, this.options);

    if (this.uniqueTestID && !this.ctx.params?.IsUnitTest) {
      throw new Error("Cannot specify uniqueKey for DynamoDBClient without being in a unit test");
    }
  }

  /**
   * Returns database Item object.
   *
   * @param tableName - Name of DynamoDB table WITHOUT "_{env}"
   * @param key - Key object - { keyName: "keyValue" }
   *
   * @example
   * ```js
   * // Get Card by cardToken
   * const card = await db.get("Cards", { cardReferenceID: '222U24J3Y3' });
   * ```
   */
  public async get<T>(tableName: string, key: IAttributeMap, attributes?: string[]) {
    const params: DynamoDB.DocumentClient.GetItemInput = {
      TableName: this.getFullTableName(tableName),
      Key: key,
      ConsistentRead: true,
    };

    if (attributes) {
      params.ProjectionExpression = attributes.join(",");
    }

    this.ctx.logger?.verbose("DynamoDB get item", params);
    const data = await this.dc.get(params).promise();
    const constraints = Constraints.getConstraintsData(this.ctx, tableName);
    const result = Constraints.isItemActionPermitted(constraints, data.Item)
      ? data.Item
      : undefined;
    return result as T;
  }

  /**
   * Returns array of database Item objects.
   *
   * @param tableName - Name of DynamoDB table WITHOUT "_{env}"
   * @param options:
   * - indexName - Secondary Index name. Use `null` to query data by primary key.
   * - key - Key object - { keyName: "keyValue" }
   * - filter - Filter object - { keyName: "keyValue" }
   *
   * @example
   * ```js
   * // Get WebHooks by idMatchNumber
   * const webhooks = await db.read("WebHookTransaction", { key: { idMatchNumber: '04HHM24LNT' } });
   * // Get WebHooks by idMatchNumber, filtered by approvalCode
   * const webhooks = await db.read("WebHookTransaction", { key: { idMatchNumber: '04HHM24LNT' }, filter: { approvalCode, 493031 } });
   * // Get Cards by cardholderId
   * const cards = await db.read("Cards", { indexName: "cardholderID-index", key: { cardholderID: '5df95f74f3f8c70eb8d41b3b' } });
   * ```
   */
  public async read<T>(tableName: string, options?: IDBReadOptions, omitConstraints = false) {
    const {
      indexName = null,
      key,
      filter = null,
      attributes,
      offset,
      limit,
      sortDirection,
    } = options ?? {};

    const params: DynamoDB.DocumentClient.QueryInput = {
      TableName: this.getFullTableName(tableName),
      // @ts-expect-error TS2322
      IndexName: indexName,
      ConsistentRead: indexName === null,
    };

    let operation = "scan";
    if (key) {
      const expression = this.buildExpression(params, key);
      if (expression) {
        params.KeyConditionExpression = expression;
      }
      operation = "query";
    }

    const constraints = omitConstraints
      ? null
      : Constraints.getConstraintsData(this.ctx, tableName, "read", indexName);
    const applyConstraintsToQuery = constraints?.list && constraints?.list.length <= 100;

    if (filter || constraints) {
      const constraintsToApply = applyConstraintsToQuery ? constraints : null;
      const expressionData = this.mergeConstraintsToFilter(constraintsToApply, filter);
      const expression = this.buildExpression(params, expressionData, {
        startIndex: key ? Object.keys(key).length : 0,
      });
      if (expression) {
        params.FilterExpression = expression;
      }
    }

    if (attributes) {
      params.ProjectionExpression = attributes.map((item) => `#p_${item}`).join(",");
      attributes.forEach((item) => {
        params.ExpressionAttributeNames ??= {};
        params.ExpressionAttributeNames[`#p_${item}`] = item;
      });
    }

    if (limit) {
      // Attention! Limit is applied for the fetch, which is before the filtering. This means there are no guarantees that a Limit will contain all matching items.
      params.Limit = limit;
    }

    if (sortDirection) {
      // By default, the sort order is ascending. (ScanIndexForward=true)
      params.ScanIndexForward = sortDirection === SortDirection.ASC;
    }

    this.ctx.logger?.verbose("DynamoDB read", params);
    const allItems: T[] = [];

    let lastEvaluatedKey = offset ?? null;
    do {
      if (lastEvaluatedKey) params.ExclusiveStartKey = lastEvaluatedKey;

      let newItems: T[] = [];
      const data = await this.dc[operation](params).promise();
      newItems = applyConstraintsToQuery
        ? data.Items
        : data.Items.filter((item) => Constraints.isItemActionPermitted(constraints, item));
      allItems.push(...newItems);

      if (!data.LastEvaluatedKey) break;

      lastEvaluatedKey = data.LastEvaluatedKey;

      if (limit) {
        params.Limit = limit - allItems.length;
        if (params.Limit <= 0) {
          allItems.splice(limit);
          break;
        }
      }
    } while (lastEvaluatedKey);

    return allItems;
  }

  public async write(...items: IWriteItem[]): Promise<void> {
    const paramsList = (items || []).map((item) => this.buildWriteParams(item)).filter(Boolean);

    if (!paramsList?.length || !paramsList[0]) {
      this.ctx.logger?.warn("DynamoDBClient.write called with no items to update. No action.");
      return;
    }

    let params:
      | (DynamoDB.DocumentClient.QueryInput &
          Partial<DynamoDB.DocumentClient.Put & DynamoDB.DocumentClient.Delete>)
      | DynamoDB.DocumentClient.TransactWriteItemsInput;
    let operation: string;
    if (paramsList.length > 1) {
      operation = "transactWrite";
      params = {
        TransactItems: paramsList.map((item) => ({
          [item.Item ? "Put" : "Delete"]: item,
        })),
      };
    } else {
      [params] = paramsList;
      operation = (params as DynamoDB.DocumentClient.Put).Item ? "put" : "delete";
    }

    this.ctx?.logger?.verbose("DynamoDB write", { params });
    try {
      await this.dc[operation](params).promise();
    } catch (err) {
      // Clients could still check isRetryableError() themselves but we have a lot
      // of legacy code that looks for this specific error code, so we need to keep
      // rewriting it here.
      if (
        isRetryableError(err) && // TODO: Remove this code remap once service code has been updated to call isRetryableError()
        // @ts-expect-error TS18046
        err.code != "ConditionalCheckFailedException"
      ) {
        // @ts-expect-error TS18046
        err.originalCode = err.code;
        // @ts-expect-error TS18046
        err.code = "ConditionalCheckFailedException";
      }
      throw err;
    }
  }

  public buildWriteTransaction(): IWriteTransactionBuilder {
    return new WriteTransactionBuilder(this);
  }

  private getFullTableName(tableName: string): string {
    const name = tableName.startsWith("$") ? tableName.slice(1) : `${tableName}_${this.env}`;
    return this.uniqueTestID ? `${name}_${this.uniqueTestID}` : name;
  }

  /** This is only public for unit tests */
  public buildExpression(
    params: DynamoDB.DocumentClient.QueryInput,
    conditions: IAttributeMap,
    { startIndex = 0, indexPrefix = "" }: { indexPrefix?: string; startIndex?: number } = {},
  ) {
    if (!params || !conditions) return;

    let indexCount = startIndex;
    const expressions: string[] = [];

    const addCondition = (name: string, operator: string, value: unknown) => {
      const index = `${indexPrefix ? indexPrefix + "__" : ""}${indexCount}`;
      if (name === "$and" || name === "$or" /** yes, these are intended to mimic mongodb */) {
        if (!Array.isArray(value)) {
          throw new CIDError(
            `dynamodb operator ${operator} should have array values, but got: ${value as string}`,
          );
        }
        const nestedExpressions: string[] = [];
        let nestedStartIndex = 0;
        for (const nestedCondition of value.filter(Boolean)) {
          const nestedExpression = this.buildExpression(params, nestedCondition, {
            startIndex: nestedStartIndex,
            indexPrefix: index,
          });
          if (nestedExpression) {
            nestedExpressions.push(nestedExpression);
            nestedStartIndex++;
          }
        }
        if (nestedExpressions.length) {
          if (name === "$and") {
            expressions.push(nestedExpressions.map(groupNestedExpression).join(" and "));
          } else {
            expressions.push(`(${nestedExpressions.map(groupNestedExpression).join(" or ")})`);
          }
        }
      } else {
        let keyAlias = `#k${index}`;
        const valueAlias = `:v${index}`;

        params.ExpressionAttributeNames ??= {};

        if (name.includes(NESTED_DELIMITER)) {
          const keys = name.split(NESTED_DELIMITER).map((k, i) => {
            const kAlias = `#k${index}_${i}`;
            // @ts-expect-error TS18048
            params.ExpressionAttributeNames[kAlias] = k;
            return kAlias;
          });
          keyAlias = keys.join(".");
        } else {
          params.ExpressionAttributeNames[keyAlias] = name;
        }

        if (value === undefined) {
          expressions.push(`attribute_not_exists(${keyAlias})`);
        } else {
          switch (operator.toLowerCase()) {
            case "attribute_exists":
            case "attribute_not_exists":
              expressions.push(`${operator}(${keyAlias})`);
              break;
            case "begins_with":
            case "contains":
            case "attribute_type":
              params.ExpressionAttributeValues ??= {};
              params.ExpressionAttributeValues[valueAlias] = value;
              expressions.push(`${operator}(${keyAlias}, ${valueAlias})`);
              break;
            case "between": {
              if (!Array.isArray(value)) {
                throw new CIDError(
                  `dynamodb operator ${operator} should have array values, but got: ${
                    value as any
                  }`,
                );
              }
              params.ExpressionAttributeValues ??= {};
              const upperAlias = `:u${index}`;
              [
                params.ExpressionAttributeValues[valueAlias],
                params.ExpressionAttributeValues[upperAlias],
              ] = value as string[];
              expressions.push(`${keyAlias} BETWEEN ${valueAlias} AND ${upperAlias}`);
              break;
            }
            case "in": {
              if (!Array.isArray(value)) {
                throw new CIDError(
                  `dynamodb operator ${operator} should have array values, but got: ${
                    value as any
                  }`,
                );
              }
              params.ExpressionAttributeValues ??= {};
              const values = (value as string[]).map((v, i) => {
                const vAlias = `:v${index}_${i}`;
                // @ts-expect-error TS18048
                params.ExpressionAttributeValues[vAlias] = v;
                return vAlias;
              });
              if (values.length > IN_OPERATOR_MAX_VALUES) {
                const parts: string[] = [];
                for (let m = 0; m < values.length; m += IN_OPERATOR_MAX_VALUES) {
                  // slice() doesn't care if we go over ... it will just give us whatever is left.
                  parts.push(
                    `${keyAlias} IN (${values.slice(m, m + IN_OPERATOR_MAX_VALUES).join(", ")})`,
                  );
                }
                expressions.push(`(${parts.join(" OR ")})`);
              } else {
                expressions.push(`${keyAlias} IN (${values.join(", ")})`);
              }
              break;
            }
            case "=":
            case "<>":
            case "<":
            case "<=":
            case ">":
            case ">=":
              params.ExpressionAttributeValues ??= {};
              params.ExpressionAttributeValues[valueAlias] = value;
              expressions.push(`${keyAlias} ${operator} ${valueAlias}`);
              break;
            default: {
              const error = new CIDError(`Unrecognized dynamodb operator: ${operator}`);
              // Be aware that various "retry" wrappers often suppress the thrown error,
              // so make sure we at least log it with a stack trace.
              this.ctx.logger.error(error.message, { conditions, error });
              throw error;
            }
          }
        }
      }
      indexCount++;
    };

    for (const name in conditions) {
      const value = conditions[name];
      if (typeof value === "object") {
        if (name == "$or" || name == "$and") {
          addCondition(name, name, value);
        } else {
          for (const operator in value) {
            addCondition(name, operator, value[operator]);
          }
        }
      } else {
        addCondition(name, "=", value);
      }
    }

    if (!expressions.length || !expressions[0]) {
      return undefined;
    } else if (expressions.length == 1 && conditions["$or"] && expressions[0].startsWith("(")) {
      // In order to avoid a 'redundant parentheses' error, make sure we remove the
      // outer parentheses from a single $or filter.
      return expressions[0].slice(1, -1);
    }
    return expressions.join(" and ");
  }

  private buildWriteParams(item: IWriteItem) {
    const params: DynamoDB.DocumentClient.QueryInput &
      Partial<DynamoDB.DocumentClient.Put & DynamoDB.DocumentClient.Delete> = {
      TableName: this.getFullTableName(item.tableName),
    };

    if (item.itemToPut) {
      params.Item = item.itemToPut;
    } else if (item.keyToDelete) {
      params.Key = item.keyToDelete;
    }

    if (item.conditions) {
      const expression = this.buildExpression(params, item.conditions);
      if (expression) {
        params.ConditionExpression = expression;
      }
    }

    return params;
  }

  private mergeConstraintsToFilter(
    constraints: ConstraintsData,
    originalFilter?: IAttributeMap | null,
  ): IAttributeMap {
    const filter = originalFilter || {};

    if (!constraints) {
      return filter;
    }

    const { field, list } = constraints;
    filter[field] = filter[field] || {};

    if (filter[field].IN) {
      filter[field].IN = [...new Set([...filter[field].IN, ...list])];
    } else if (typeof filter[field] === "object") {
      filter[field].IN = list;
    } else if (!list.includes(filter[field])) {
      filter[field] = { IN: list };
    }

    return filter;
  }
}
