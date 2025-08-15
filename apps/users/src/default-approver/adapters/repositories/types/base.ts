export type DynamoRecord = {
  PK: `ORG#${string}`;
  SK: `USERID#${string}`;
};

export type DynamoRecordGSI1 = {
  "GSI1-PK": `ORG#${string}`;
  "GSI1-SK": `USERID#${string}#STATUS#${string}`;
};

export type BaseEntity = {
  entityType: string;
};
