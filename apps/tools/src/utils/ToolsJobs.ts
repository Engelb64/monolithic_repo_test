import { DynamoDB } from "aws-sdk";
import { v4 as uuidv4 } from "uuid";

export type IToolsJob = {
  data: any;
  id: string;
  status: string;
  type: string;
};

export enum ToolsJobType {
  corpayTransactions = "corpay-transactions",
  corpayCards = "corpay-cards",
  copyOrg = "copy-org",
  testOrgSetup = "test-org-setup",
  testOrgTearDown = "test-org-tear-down",
  createExpenses = "test-org-create-expenses",
}

export class ToolsJobs {
  private env: string;
  private type: string;
  private tableName: string;
  private singleRun: boolean;
  private static db: DynamoDB.Types.DocumentClient = new DynamoDB.DocumentClient({
    service: new DynamoDB({
      apiVersion: "2012-08-10",
      region: "us-west-2",
      httpOptions: { timeout: 2000 },
    }),
    convertEmptyValues: true,
  });

  private static getTTL(days = 14): number {
    return Date.now() + days * 86400000; // 14 days
  }

  public static async getJobByID(env: string, jobID: string) {
    const params = {
      TableName: `ToolsJobs_${env}`,
      Key: {
        id: jobID,
      },
    };

    const result = await ToolsJobs.db.get(params).promise();

    if (!result.Item) {
      throw {
        name: "Not found",
        message: `Job not found - ${jobID}`,
        status: 404,
        statusCode: 404,
      };
    }
    return result.Item as IToolsJob;
  }

  public static async cancelJob(env: string, jobID: string, data = {}) {
    const job = await ToolsJobs.getJobByID(env, jobID);
    const jobData: IToolsJob = { ...job.data, ...data };
    const item = {
      ...job,
      data: jobData,
      updateDate: new Date().toISOString(),
      ttl: ToolsJobs.getTTL(),
      status: "cancelled",
    };

    const params: DynamoDB.DocumentClient.PutItemInput = {
      TableName: `ToolsJobs_${env}`,
      Item: item,
    };

    await ToolsJobs.db.put(params).promise();

    return params.Item.status || job.status;
  }

  constructor(env: string, type: ToolsJobType, singleRun = false) {
    this.env = env;
    this.type = type;
    this.tableName = `ToolsJobs_${env}`;
    this.singleRun = singleRun;
  }

  public async getActiveJobs(): Promise<IToolsJob[]> {
    const params = {
      TableName: this.tableName,
      IndexName: "type-status-index",
      ExpressionAttributeNames: {
        "#type": "type",
        "#status": "status",
      },
      ExpressionAttributeValues: {
        ":type": this.type,
        ":status": "active",
      },
      KeyConditionExpression: "#type = :type AND #status = :status",
    };

    const result = await ToolsJobs.db.query(params).promise();
    return result.Items as IToolsJob[];
  }

  public async startJob(data: any): Promise<string> {
    if (this.singleRun) {
      const active = await this.getActiveJobs();

      if (active.length) {
        throw {
          name: "Conflict",
          message: `Active job found - ${active[0]?.id}`,
          status: 409,
          statusCode: 409,
        };
      }
    }

    const newJobID = uuidv4();
    const params = {
      TableName: this.tableName,
      Item: {
        id: newJobID,
        type: this.type,
        status: "active",
        startDate: new Date().toISOString(),
        data,
      },
    };

    await ToolsJobs.db.put(params).promise();

    return newJobID;
  }

  public async updateJob({
    jobID,
    status,
    data,
    addTTL = false,
  }: {
    data: any;
    jobID: string;
    status: string | null;
    addTTL?: boolean;
  }): Promise<string> {
    const job = await ToolsJobs.getJobByID(this.env, jobID);
    const jobData = { ...job.data, ...data };
    const item = { ...job, data: jobData, updateDate: new Date().toISOString() };

    const params: DynamoDB.DocumentClient.PutItemInput = {
      TableName: this.tableName,
      Item: item,
    };

    if (status) {
      params.Item.status = status;
    }

    if (addTTL) {
      params.Item.ttl = ToolsJobs.getTTL();
    }

    await ToolsJobs.db.put(params).promise();

    return params.Item.status || job.status;
  }

  public async finishJob(jobID: string, isSuccessful: boolean, data: any): Promise<void> {
    const job = await ToolsJobs.getJobByID(this.env, jobID);

    if (job.status !== "active" && job.status !== "pending") {
      return;
    }

    const jobData = { ...job.data, ...data };
    const item = {
      ...job,
      status: isSuccessful ? "complete" : "failed",
      data: jobData,
      finishDate: new Date().toISOString(),
      ttl: ToolsJobs.getTTL(),
    };

    const params = {
      TableName: this.tableName,
      Item: item,
    };

    await ToolsJobs.db.put(params).promise();

    return;
  }
}
