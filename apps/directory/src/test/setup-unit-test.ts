import type { DynamoDB } from "aws-sdk";
import { vi } from "vitest";

import { Time, type IUser, type IUserWithData } from "@core/common";
import { Expect, LocalDynamoDBHelper } from "@core/test-utils";
import { UsersMappingDDL } from "@core/test-utils/src/DynamoSchemas";
import { getMockContext } from "@core/test-utils/src/Mocks";

import { API } from "../lib/api";

vi.stubEnv("CID_DB_ENV", "dev");
const tableSchemas: DynamoDB.DocumentClient.CreateTableInput[] = [UsersMappingDDL];

export const dynamoHelper = new LocalDynamoDBHelper("directory");

export const ctx = getMockContext({
  service: "directory-tests",
  params: {
    IsUnitTest: true,
    dbClient: dynamoHelper.DBClientFactory(),
  },
  useLogger: true,
});
Expect.exists(ctx.params);

export const api = new API(ctx.params);

export const setup = async () => {
  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
};

export const formatUserForDynamoDB = (user: IUser): IUserWithData => {
  return {
    ...user,
    loginID: user.loginID.toLowerCase(),
    key: user.ID,
    timeStamp: Time.now(),
  };
};
