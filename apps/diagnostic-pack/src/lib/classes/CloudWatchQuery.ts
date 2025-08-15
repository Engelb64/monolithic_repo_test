import { CloudWatchLogs } from "aws-sdk";

import { Utils } from "@core/common";

export type ICloudWatchQueryParams = {
  endTime: number;
  limit: number;
  logGroupNames: string[];
  queryString: string;
  startTime: number;
};

export type ICloudWatchQuery = {
  getLogs(params: ICloudWatchQueryParams): Promise<CloudWatchLogs.QueryResults | undefined>;
};

export class CloudWatchQuery implements ICloudWatchQuery {
  private cwl: CloudWatchLogs;
  private queryId: string | undefined;
  private queryTime = 0;

  constructor() {
    this.cwl = new CloudWatchLogs({ region: "us-west-2" });
  }

  private async startQuery(params: CloudWatchLogs.StartQueryRequest): Promise<void> {
    const data = await this.cwl.startQuery(params).promise();

    this.queryId = data.queryId;
  }

  private async endQuery(): Promise<void> {
    if (!this.queryId) {
      return;
    }

    await this.cwl.stopQuery({ queryId: this.queryId }).promise();
  }

  private async checkQuery() {
    if (!this.queryId) {
      throw new Error("Query ID is not set");
    }

    try {
      return await this.cwl.getQueryResults({ queryId: this.queryId }).promise();
    } catch (error) {
      await this.endQuery();
      throw error;
    }
  }

  private async getResults() {
    let data = await this.checkQuery();

    while (this.queryTime < 10000 && (data.status === "Scheduled" || data.status === "Running")) {
      const ms = 1000;

      this.queryTime += ms;
      await Utils.wait(ms);

      data = await this.checkQuery();
    }

    return data.results;
  }

  async getLogs(params: ICloudWatchQueryParams) {
    await this.startQuery(params);

    return await this.getResults();
  }
}
