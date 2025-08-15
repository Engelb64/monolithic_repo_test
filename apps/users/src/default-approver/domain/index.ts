/**
 * DbEventName enum represents the type of events that can occur in DynamoDB.
 *
 * @enum {string}
 *
 * @property {string} INSERT - Represents an insert operation in DynamoDB.
 * @property {string} MODIFY - Represents a modify operation in DynamoDB.
 * @property {string} REMOVE - Represents a remove operation in DynamoDB.
 */
export enum DbEventName {
  INSERT = "INSERT",
  MODIFY = "MODIFY",
  REMOVE = "REMOVE",
}
