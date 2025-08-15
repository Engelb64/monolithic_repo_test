import type { S3Event } from "aws-lambda";
import type AWS from "aws-sdk";

import { AWSUtils, type IContext, type Lambda } from "@core/common";
import { MicroService } from "@core/service";

import packageJSON from "../package.json";
import { Mongo } from "./mongo";

export class S3Service extends MicroService {
  constructor(params: any) {
    super(packageJSON);
    this.params = params;
  }

  public createCtx(lambdaContext: Lambda.ILambdaContext): IContext {
    const ctx = this.createCIDContext(lambdaContext);
    const requestid = lambdaContext.awsRequestId;
    if (requestid) {
      ctx.logger.set("requestid", requestid);
    }
    ctx.requestID = requestid;

    ctx.params = this.params;
    ctx.user = {
      ID: "OrganizationsService",
      loginID: "organizations-service@centerid.com",
    } as any;

    return ctx;
  }

  private static async setOrgsDueDate(ctx, orgsData: Record<string, string[]>): Promise<void> {
    const dates = Object.keys(orgsData);

    for (const date of dates) {
      const orgs = orgsData[date];
      const data = {
        "creditStatements.lastStatementDateTime": {
          statementName: "lastStatementDateTime",
          timeStamp: date,
        },
      };
      await Mongo.updateOrgsByAccountCode(ctx, orgs!, data);
    }

    return;
  }

  async invoke(event: S3Event, lambdaContext: Lambda.ILambdaContext): Promise<void> {
    const ctx = this.createCtx(lambdaContext);
    const srcBucket = event.Records[0]?.s3.bucket.name;
    const { key } = event.Records[0]?.s3.object as { key: string };
    const srcKey = decodeURIComponent(key.replace(/\+/g, " "));
    await S3Service.processS3Object(ctx, srcBucket!, srcKey);
  }

  static async processS3Object(ctx: IContext, srcBucket: string, srcKey: string): Promise<void> {
    let orgsUpdated = 0;
    try {
      const params: AWS.S3.Types.GetObjectRequest = {
        Bucket: srcBucket,
        Key: srcKey,
      };
      const s3: AWS.S3 = AWSUtils.createS3(ctx);
      const data = await s3.getObject(params).promise();
      const text = data.Body?.toString() || "";
      const orgData = {};
      const rows = text.split(/\r?\n/);

      rows.forEach((row) => {
        const [acctCode, , , lastBill] = row.split(",");
        const code = acctCode?.replace(/"/g, "") ?? "";
        if (code.length === 5 && lastBill) {
          const dateToCheck = new Date(lastBill).getTime() + 36 * 60 * 60 * 1000; // give it 36 hours to provide statement
          const key = new Date(dateToCheck).toISOString();

          orgData[key] ??= [];
          orgData[key].push(code);
          orgsUpdated++;
        }
      });

      await S3Service.setOrgsDueDate(ctx, orgData);

      ctx.logger.verbose(
        `Billing Setup file ${srcBucket}/${srcKey} processed successfully, ${orgsUpdated} orgs updated.`,
      );
      // @ts-expect-error these parameters don't match signatures
      return null;
    } catch (ex) {
      ctx.logger.error(`Error processing ${srcKey} in bucket ${srcBucket}`, { ex });
      throw ex;
    }
  }
}
