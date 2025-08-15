import { RemovalPolicy } from "aws-cdk-lib";
import { Table, type StackContext } from "sst/constructs";

import { isProd } from "../packages/environments";

export const SftpDynamo = ({ stack }: StackContext) => {
  return new Table(stack, `Sftp_${stack.stage}`, {
    fields: {
      ID: "string",
      orgID: "string",
    },
    primaryIndex: { partitionKey: "ID", sortKey: "orgID" },
    globalIndexes: {
      orgID: {
        partitionKey: "orgID",
        projection: "all",
      },
    },
    cdk: {
      table: {
        removalPolicy: isProd(stack) ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
        pointInTimeRecovery: isProd(stack),
      },
    },
  });
};
