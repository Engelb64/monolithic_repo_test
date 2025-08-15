/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2022 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import _ from "lodash";

import type { Api, IContext } from "@core/common";
import { ApiResponse, LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { ReportsUtils } from "./utils";

type IRequest = Api.IRequest;

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0/statements/{year}", API.getFileList.bind(this));
    this.on("GET", "/v3.0/statements/{year}/{ID}/signeduri", API.getSignedURL.bind(this));
  }

  static async getFileList(request: IRequest, ctx: IContext): Promise<any> {
    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    if (!orgID)
      return ApiResponse.invalidRequest("You must specify the org ID when calling this API.");

    const requestedYear = request.pathParams?.year;

    if (!requestedYear || !Validators.YearValidator.isValid(requestedYear)) {
      return ApiResponse.invalidParameter("year");
    }
    const year = ReportsUtils.parseYear(requestedYear);

    const path = ReportsUtils.getReportBucketPath(orgID, year, "statements");

    const params = {
      Bucket: ctx.config?.buckets?.reports,
      Delimiter: "/",
      Prefix: `${path}/`,
    };

    ctx.logger.info(`Get statements for org ${orgID}...`);
    ctx.logger.info(`Bucket name ${params.Bucket}...`);
    ctx.logger.info(`Listing files in ${path}...`);

    try {
      if (!params.Bucket) {
        throw new Error("params.Bucket should not be empty");
      }

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const data = await ctx.params.s3UtilsV2.getListObject(
        params.Bucket,
        params.Prefix,
        params.Delimiter,
      );
      let results: {
        ID: string;
        type: string;
        period?: string;
      }[] = [];

      if (data?.Contents?.length) {
        _.forEach(data.Contents, (item: any) => {
          if (item.Key.startsWith(path)) {
            //Only return CSV and PDF files.
            const fileInfo = ReportsUtils.getFileFromPath(item.Key);

            if (fileInfo && _.includes(["csv", "pdf"], fileInfo.extension)) {
              const reportInfo = {
                ID: fileInfo.longName, //This will get protected. Yay field protection!
                period: fileInfo.shortName,
                type: fileInfo.extension,
              };

              results.push(reportInfo);
            }
          }
        });

        //Sort by period in ascending order.
        results = _.sortBy(results, "period");
      }

      return ApiResponse.ok(results);
    } catch (err) {
      ctx.logger.error("Failed to list objects in S3.", err);
      return ApiResponse.serverError();
    }
  }

  static async getSignedURL(request: IRequest, ctx: IContext) {
    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    const requestedYear = request.pathParams?.year;
    const reportID = request.pathParams?.ID;

    if (!orgID)
      return ApiResponse.invalidRequest("You must specify the org ID when calling this API.");

    if (!requestedYear || !Validators.YearValidator.isValid(requestedYear)) {
      return ApiResponse.invalidParameter("year");
    }
    const year = ReportsUtils.parseYear(requestedYear);

    const path = ReportsUtils.getReportBucketPath(orgID, year, "statements");
    const tempFile = ReportsUtils.getTempFileName();
    //
    //This function:
    //      Takes the requested file
    //      Makes a temporary copy of it
    //      Return a signed URI to the temp file
    //
    const params = {
      CopySource: `${ctx.config?.buckets?.reports}/${path}/${reportID}`,
      Bucket: ctx.config?.buckets?.reports,
      Key: tempFile,
    };
    try {
      ctx.logger.info(`Copying ${params.CopySource} to ${params.Key}...`, params);
      if (!params.Bucket) {
        throw new Error("params.Bucket should not be empty");
      }
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      await ctx.params?.s3UtilsV2.copyFile(params.CopySource, params.Bucket, params.Key);
    } catch (error) {
      ctx.logger.error("Failed to copy report to public bucket.", { error });
      return ApiResponse.serverError();
    }

    try {
      const signedURL = await ctx.params?.s3UtilsV2.getSignedUrl(
        params.Bucket,
        "getObject",
        params.Key,
      );
      return ApiResponse.ok({ URI: signedURL });
    } catch (err) {
      ctx.logger.error(`Failed to get signed URL for ${reportID}`, err);
      return ApiResponse.serverError();
    }
  }
}
