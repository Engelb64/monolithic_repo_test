/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2022 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import { PassThrough } from "stream";
import * as csv from "@fast-csv/format";
import type * as AWS from "aws-sdk";
import * as Exceljs from "exceljs";
import * as _ from "lodash";

import { CostCenters, FieldUIType, Forms, Jobs, Policies, type IField } from "@core/center-sdk";
import { Permissions, RoleCode, type Api, type IContext, type Types } from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import {
  DEFAULT_ROWS,
  DEFAULT_ROWS_V2,
  SftpDirectories,
  SftpSortingOrder,
  TEMPLATE_NAME,
  type CsvWriter,
  type IRow,
  type ISftpConfig,
} from "./interfaces";
import { MongoSftp } from "./MongoSftp";

const DEFAULT_ITEMS_LIMIT = 25;
const ADMIN_ACCESS = {
  roles: [RoleCode.FM],
  permissions: [Permissions.sftp.admin],
};

export class API extends LambdaApi {
  constructor(dependencies: Types.IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("POST", "/v3.0/configure", API.configureSftp.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("PUT", "/v3.0/keys", API.updateSshKey.bind(this), { accessRequirements: ADMIN_ACCESS });
    this.on("GET", "/v3.0", API.getSftpFilesByOrgID.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("DELETE", "/v3.0", API.removeSftpConnection.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("POST", "/v3.0/template", API.generateCsvTemplate.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("DELETE", "/v3.0/keys/{sshPublicKeyId}", API.removePublicKey.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("POST", "/v3.0/files/download", API.getSftpFileUrl.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("DELETE", "/v3.0/files", API.removeFiles.bind(this), {
      accessRequirements: ADMIN_ACCESS,
    });
    this.on("GET", "/v3.0/keys", API.getPublicKeysByUser.bind(this));
  }

  static async getPublicKeysByUser(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const config = await API.getSFTPConfig(ctx);

    const sftp: AWS.Transfer = new ctx.params!.SFTP!({ region: ctx.config.region });

    const awsTransferFamilyUser = await API.getInfoByOrgID(orgID, ctx);
    if (!awsTransferFamilyUser) {
      throw ApiResponse.notFound();
    }

    const params = {
      ServerId: config.serverId,
      UserName: orgID,
    };
    const sftpUserInfo = await sftp.describeUser(params).promise();

    const sshPublicKeyIds = sftpUserInfo.User?.SshPublicKeys
      ? sftpUserInfo.User.SshPublicKeys.map((key) => key.SshPublicKeyId)
      : [];

    return ApiResponse.ok({
      userName: orgID,
      serverUrl: config.serverUrl,
      sshPublicKeyIds,
    });
  }

  static async getSftpFilesByOrgID(request: Api.IRequest, ctx: IContext) {
    const url = _.get(request, "requestURI", null);
    //If no requested offset specified, then use the ID of the first item. This starts us at the first page.
    const sortingParam = _.get(request, "queryParams.sortby", "");
    const orderParam = _.get(request, "queryParams.order", "");
    const mongo = new MongoSftp(ctx);

    const sort = sortingParam || "date";
    const direction =
      orderParam === "descend" ? SftpSortingOrder.DESCENDING : SftpSortingOrder.ASCENDING;

    const grouppedItems = await mongo.getAll(sort, direction);

    const paginatedResponse: { body: unknown } = ApiResponse.pagedCollection(
      url!,
      grouppedItems,
      DEFAULT_ITEMS_LIMIT,
      ctx,
    );
    const pagination = _.get(paginatedResponse.body, "pagination", null);
    const items = _.get(paginatedResponse.body, "items", grouppedItems);

    return ApiResponse.ok({
      items,
      pagination,
    });
  }

  static async configureSftp(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse<{ serverId: string; userName: string }>> {
    const { orgID } = ctx.user;

    const awsTransferFamilyUser = await API.getInfoByOrgID(orgID, ctx);

    if (awsTransferFamilyUser)
      throw ApiResponse.invalidRequest("Such organization already exists.");

    const config = await API.getSFTPConfig(ctx);
    let sshPublicKey = "";

    if (request.requestBody?.sshPublicKey) {
      sshPublicKey = request.requestBody?.sshPublicKey;
    }

    await API.createS3Folders(orgID, config, ctx);

    await API.generateTemplates(orgID, config, ctx);

    const createUserResponse = await API.createSFTPUser(orgID, config, ctx);

    if (sshPublicKey) {
      await API.importSshKey(orgID, sshPublicKey, ctx);
    }

    return ApiResponse.ok({
      serverId: createUserResponse.ServerId,
      userName: createUserResponse.UserName,
    });
  }

  static async updateSshKey(request: Api.IRequest, ctx: IContext) {
    if (!request.requestBody) throw ApiResponse.requestBodyRequired();
    if (_.isEmpty(request.requestBody?.sshPublicKey))
      throw ApiResponse.parameterRequired("sshPublicKey");

    const { orgID } = ctx.user;

    await API.importSshKey(orgID, request.requestBody?.sshPublicKey, ctx);

    return ApiResponse.noContent();
  }

  static async removePublicKey(request: Api.IRequest, ctx: IContext) {
    const sshPublicKeyId = _.get(request, "pathParams.sshPublicKeyId");

    if (!sshPublicKeyId) throw ApiResponse.parameterRequired("sshPublicKeyId");

    const { orgID } = ctx.user;

    await API.deleteSshKey(orgID, sshPublicKeyId, ctx);

    return ApiResponse.noContent();
  }

  static async removeFiles(request: Api.IRequest, ctx: IContext) {
    if (!request.requestBody) throw ApiResponse.requestBodyRequired();

    const { originalFilePath, errorFilePath } = request.requestBody;

    if (_.isEmpty(originalFilePath)) throw ApiResponse.parameterRequired("originalFilePath");

    const mongo = new MongoSftp(ctx);

    const { orgID } = ctx.user;

    const s3 = new ctx.params!.S3!({ region: ctx.config.region });

    const config = await API.getSFTPConfig(ctx);

    const orgFiles = await API.getOrgFiles({ s3, Bucket: config.serverUrl, orgID });

    if (!orgFiles.some((item) => item.Key === originalFilePath)) {
      ctx.logger.info(
        `Such key was not found in specified organization ${orgID}`,
        originalFilePath,
      );
      throw ApiResponse.notFound();
    }

    const s3FilesToDelete = [
      {
        Key: originalFilePath,
      },
    ];

    if (errorFilePath) {
      if (orgFiles.some((item) => item.Key === errorFilePath)) {
        s3FilesToDelete.push({ Key: errorFilePath });
      } else {
        ctx.logger.info("Error file with such key wasn`t found", errorFilePath);
      }
    }

    await API.removeS3Files(config.serverUrl, s3FilesToDelete, ctx);

    await mongo.deleteByFileName(originalFilePath, orgID);

    ctx.logger.info("Files were removed successfully:", s3FilesToDelete);

    return ApiResponse.noContent();
  }

  static async removeSftpConnection(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const config = await API.getSFTPConfig(ctx);

    const awsTransferFamilyUser = await API.getInfoByOrgID(orgID, ctx);

    if (!awsTransferFamilyUser) throw ApiResponse.notFound();

    await Promise.all([
      API.removeS3Folders(orgID, config, ctx),
      API.removeSftpUser(orgID, config, ctx),
    ]);

    return ApiResponse.ok({
      message: "deleted",
    });
  }

  static async generateCsvTemplate(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;

    const s3 = new ctx.params!.S3!({ region: ctx.config.region });

    const config = await API.getSFTPConfig(ctx);

    const awsTransferFamilyUser = await API.getInfoByOrgID(orgID, ctx);

    if (!awsTransferFamilyUser) throw ApiResponse.notFound();

    const fields = await API.getCustomFields(orgID, ctx);

    ctx.logger.info("Generating sftp guidelines file v2...");
    const key = `${orgID}/templates/${TEMPLATE_NAME}.xlsx`;
    const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    const { writeStream, promise } = API.getWriteStream({ ctx, config, key, contentType });

    await API.uploadConfigurateV2File({ ctx, writeStream, promise, fields, config });

    const url = s3.getSignedUrl("getObject", {
      Bucket: config.serverUrl,
      Key: key,
    });

    return ApiResponse.ok({
      url,
    });
  }

  static async getSftpFileUrl(request: Api.IRequest, ctx: IContext) {
    const filePath: any = _.get(request, "requestBody.filepath");

    if (_.isEmpty(filePath)) throw ApiResponse.parameterRequired("filepath");

    const { orgID } = ctx.user;

    const s3 = new ctx.params!.S3!({ region: ctx.config.region });

    const config = await API.getSFTPConfig(ctx);

    const awsTransferFamilyUser = await API.getInfoByOrgID(orgID, ctx);

    if (!awsTransferFamilyUser) throw ApiResponse.notFound();

    const fileName = filePath.split("/").pop();

    const url = s3.getSignedUrl("getObject", {
      Bucket: config.serverUrl,
      Key: filePath,
      ResponseContentDisposition: `attachment; filename="${fileName}"`,
    });

    return ApiResponse.ok({
      url,
    });
  }

  static async removeS3Files(bucket: string, s3FilesToDelete: { Key: string }[], ctx: IContext) {
    const s3 = new ctx.params!.S3!({ region: ctx.config.region });

    const params = {
      Bucket: bucket,
      Delete: {
        Objects: s3FilesToDelete,
      },
    };

    return await s3.deleteObjects(params).promise();
  }

  static async getOrgFiles({
    s3,
    Bucket,
    orgID,
    data = [],
    ContinuationToken = undefined,
  }: {
    Bucket: string;
    orgID: string;
    s3: AWS.S3;
    ContinuationToken?: string | undefined;
    data?: AWS.S3.ObjectList;
  }): Promise<AWS.S3.ObjectList> {
    const response = await s3
      .listObjectsV2({ Bucket, ContinuationToken, Prefix: `${orgID}/` })
      .promise();

    if (response.Contents) {
      data.push(...response.Contents);
    }

    if (response.IsTruncated) {
      return API.getOrgFiles({
        s3,
        Bucket,
        orgID,
        data,
        ContinuationToken: response.NextContinuationToken,
      });
    }

    return data;
  }

  static async getCustomFields(orgID: string, ctx: IContext): Promise<IField[]> {
    const listTypes = new Set([FieldUIType.list, FieldUIType.listSearch]);
    const allOrgFields: IField[] = await Forms.getExpenseFields(ctx, {
      insertListItems: false,
      showDeleted: true,
      orgID,
    });
    return allOrgFields.filter((field) => field?.isUserDefined && listTypes.has(field?.uiType));
  }

  static addRowsToStream(csvStream: CsvWriter, fields: IRow[]) {
    const rows: IRow[] = [...DEFAULT_ROWS, ...fields];
    rows.forEach((row) => csvStream.write(row));

    return csvStream;
  }

  static async uploadTemplate({
    orgID,
    name,
    data,
    ctx,
  }: {
    ctx: IContext;
    data: string;
    name: string;
    orgID: string;
  }) {
    const config = await API.getSFTPConfig(ctx);

    const pass = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });

    const params = {
      Bucket: config.serverUrl,
      Key: `${orgID}/${SftpDirectories.TEMPLATES}/${name}.csv`,
      Body: pass,
      ContentType: "application/csv",
    };
    pass.write(data);
    pass.end();

    if (ctx.params?.S3) {
      await new ctx.params.S3({ region: ctx?.config?.region }).upload(params).promise();
    }
  }

  static getWriteStream({
    ctx,
    config,
    key,
    contentType,
  }: {
    config: ISftpConfig;
    ctx: IContext;
    key: string;
    contentType?: string;
  }) {
    const s3 = new ctx.params!.S3!({ region: ctx.config.region });

    const pass = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });

    const params: any = {
      Bucket: config.serverUrl,
      Body: pass,
      Key: key,
    };

    if (contentType) {
      params.ContentType = contentType;
    }

    return {
      writeStream: pass,
      promise: s3.upload(params).promise(),
    };
  }

  static async uploadStream(writeStream: PassThrough, promise: Promise<any>, fields: IRow[]) {
    const csvStream = csv.format({ headers: true, writeHeaders: false });

    csvStream.pipe(writeStream);

    API.addRowsToStream(csvStream, fields);

    csvStream.end();

    await promise;
  }

  static async removeS3Folders(orgID: string, config: ISftpConfig, ctx: IContext): Promise<void> {
    const s3 = new ctx.params!.S3!({ region: ctx.config.region });
    const params = {
      Bucket: config.serverUrl,
      Prefix: `${orgID}/`,
    };

    const listedObjects = await s3.listObjectsV2(params).promise();
    if (!listedObjects.Contents?.length) {
      return;
    }

    const deleteParams: AWS.S3.DeleteObjectsRequest = {
      Bucket: config.serverUrl,
      Delete: {
        Objects: listedObjects.Contents.filter((obj): obj is { Key: string } => !!obj.Key).map(
          (obj) => ({ Key: obj.Key }),
        ),
      },
    };

    await s3.deleteObjects(deleteParams).promise();

    if (listedObjects.IsTruncated) await API.removeS3Folders(orgID, config, ctx);
  }

  static async removeSftpUser(orgID: string, config: ISftpConfig, ctx: IContext) {
    const sftp = new ctx.params!.SFTP!({ region: ctx.config.region });
    const params = {
      ServerId: config.serverId,
      UserName: orgID,
    };
    return await sftp.deleteUser(params).promise();
  }

  static async importSshKey(orgID: string, sshPublicKey: string, ctx: IContext) {
    const config = await API.getSFTPConfig(ctx);
    const sftp = new ctx.params!.SFTP!({ region: ctx.config.region });
    const params = {
      ServerId: config.serverId,
      SshPublicKeyBody: sshPublicKey,
      UserName: orgID,
    };
    return await sftp.importSshPublicKey(params).promise();
  }

  static async deleteSshKey(orgID: string, sshPublicKeyId: string, ctx: IContext) {
    const config = await API.getSFTPConfig(ctx);
    const sftp = new ctx.params!.SFTP!({ region: ctx.config.region });
    const params = {
      ServerId: config.serverId,
      SshPublicKeyId: sshPublicKeyId,
      UserName: orgID,
    };

    await sftp.deleteSshPublicKey(params).promise();
  }

  static async createS3Folders(orgID: string, config: ISftpConfig, ctx: IContext) {
    const s3 = new ctx.params!.S3!({ region: ctx.config.region });
    const params = {
      Bucket: config.serverUrl,
      Key: `${orgID}/failed/`,
      ServerSideEncryption: "AES256",
    };
    return await Promise.all([
      s3
        .putObject({
          ...params,
          Key: `${orgID}/${SftpDirectories.FAILED}/`,
        })
        .promise(),
      s3
        .putObject({
          ...params,
          Key: `${orgID}/${SftpDirectories.PROCESSED}/`,
        })
        .promise(),
      s3
        .putObject({
          ...params,
          Key: `${orgID}/${SftpDirectories.TEMPLATES}/`,
        })
        .promise(),
    ]);
  }

  static async generateTemplates(orgID: string, config: ISftpConfig, ctx: IContext) {
    const fields = await API.getCustomFields(orgID, ctx);

    const mappingField = fields.find((item) => item?.mappingRuleID);
    const customField = fields.find((item) => !item?.mappingRuleID);

    const requests = [
      Jobs.exportUsers(ctx, `${config.serverUrl}/${orgID}/${SftpDirectories.TEMPLATES}`),
      CostCenters.exportCostCenters(ctx),
    ];
    if (customField?.ID) {
      requests.push(Forms.exportListItems(ctx, customField.ID));
    }
    if (mappingField?.ID) {
      requests.push(Policies.exportMappingRules(ctx, mappingField.mappingRuleID || ""));
    }

    const results = await Promise.all(requests);
    results.shift();

    if (results.length) {
      for (const [index, item] of results.entries()) {
        const name = API.getFileName(
          { customFieldName: customField?.name, mappingFieldName: mappingField?.name },
          index,
          results.length,
        );

        try {
          if (name) {
            await API.uploadTemplate({ orgID, name, data: item, ctx });
          }
        } catch (err) {
          ctx.logger.error("Error uploading sftp template", err);
        }
      }
    }
  }

  static getFileName(item, index, length) {
    switch (index) {
      case 0:
        return "CostCenters";
      case 1:
        return length === 3 ? item?.customFieldName : `${item?.mappingFieldName}.mappingrules`;
      case 2:
        return `${item?.mappingFieldName}.mappingrules`;
      default:
        break;
    }
  }

  static async createSFTPUser(orgID: string, config: ISftpConfig, ctx: IContext) {
    const sftp = new ctx.params!.SFTP!({ region: ctx.config.region });
    const params: any = {
      Role: `arn:aws:iam::${ctx.accountID}:role/${config.role}`,
      Policy: API.getPolicy(orgID, config),
      ServerId: config.serverId,
      UserName: orgID,
      HomeDirectory: `/${config.serverUrl}/${orgID}`,
    };
    return await sftp.createUser(params).promise();
  }

  static async getInfoByOrgID(orgID, ctx: IContext): Promise<AWS.Transfer.DescribedUser | null> {
    const config = await API.getSFTPConfig(ctx);

    const sftp: AWS.Transfer = new ctx.params!.SFTP!({ region: ctx.config.region });

    const params = {
      ServerId: config.serverId,
      UserName: orgID,
    };
    let sftpUserInfo: AWS.Transfer.DescribedUser | null = null;

    try {
      const response = await sftp.describeUser(params).promise();
      sftpUserInfo = response?.User;
    } catch (err) {
      ctx.logger.warn("Failed to fetch user from transfer family", err);
    }

    return sftpUserInfo;
  }

  static getPolicy(orgID: string, config: ISftpConfig): string {
    return `{
			"Version": "2012-10-17",
			"Statement": [
				{
					"Sid": "AllowListingOfUserFolder",
					"Action": [
						"s3:ListBucket"
					],
					"Effect": "Allow",
					"Resource": [
						"arn:aws:s3:::${config.serverUrl}"
					]
				},
				{
					"Sid": "HomeDirObjectAccess",
					"Effect": "Allow",
					"Action": [
						"s3:PutObject",
						"s3:GetObject",
						"s3:DeleteObject",
						"s3:DeleteObjectVersion",
						"s3:GetObjectVersion",
						"s3:GetObjectACL",
						"s3:PutObjectACL"
					],
					"Resource": "arn:aws:s3:::${config.serverUrl}/${orgID}/*"
				}
			]
		}`;
  }

  static async getSFTPConfig(ctx: any): Promise<ISftpConfig> {
    const data: { role: string; serverId: string; serverUrl: string } =
      await ctx.queryConfig("sftp.json");
    const creds = {
      serverId: data.serverId,
      serverUrl: data.serverUrl,
      role: data.role,
    };
    return creds;
  }

  static async uploadConfigurateV2File({
    ctx,
    writeStream,
    promise,
    fields,
    config,
  }: {
    config: ISftpConfig;
    ctx: IContext;
    fields: IRow[];
    promise: Promise<unknown>;
    writeStream: PassThrough;
  }): Promise<void> {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;
    const params: AWS.S3.Types.GetObjectRequest = {
      Bucket: config.serverUrl,
      Key: "templates/Center_SFTP_naming_guidelines_template.xlsx",
    };

    const data: AWS.S3.Types.GetObjectOutput = await s3.getObject(params).promise();

    const workBook = new Exceljs.Workbook();
    await workBook.xlsx.load(data.Body as Buffer);
    const [workSheet] = workBook.worksheets;

    const rows = [
      ...DEFAULT_ROWS_V2,
      ...fields.map(({ ID, name }) => [`${ID}_Append`, `${ID}_DeactivateAndAppend`, name]),
    ];

    if (workSheet) {
      workSheet.spliceRows(3, rows.length, ...rows);
    }

    await workBook.xlsx.write(writeStream);

    await promise;
  }
}
