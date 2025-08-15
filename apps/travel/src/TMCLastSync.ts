import { applyPatch, type Operation } from "fast-json-patch";
import * as _ from "lodash";

import type { EntityType, ILastSyncDateTime, TMCName } from "@core/center-sdk";
import { ApiResponse, type Api, type IApiResponse, type IContext } from "@core/common";
import { Validators } from "@core/service";

import { MongoLastSync, type IFindLastSyncParams } from "./MongoLastSync";

export class TMCLastSync {
  static async createLastSync(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Adding record to lastSync table.");
    const orgID = request.pathParams?.orgID;
    if (!orgID) {
      throw ApiResponse.parameterRequired("orgID");
    }
    const tmcName = request.pathParams?.tmcName;
    if (!tmcName) {
      throw ApiResponse.parameterRequired("tmcName");
    }
    const entityType = request.pathParams?.entityType;
    if (!entityType) {
      throw ApiResponse.parameterRequired("entityType");
    }

    const body = request.requestBody;
    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      ctx.logger.error("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    if (!body.lastSyncDateTime) {
      return ApiResponse.invalidRequest("No lastSyncDateTime provided.");
    }

    return TMCLastSync.createMongoLastSync({
      orgID,
      tmcName: tmcName as TMCName,
      entityType: entityType as EntityType,
      lastSyncDateTime: body.lastSyncDateTime,
      ctx,
    });
  }

  static async createMongoLastSync({
    orgID,
    tmcName,
    entityType,
    lastSyncDateTime,
    ctx,
  }: {
    ctx: IContext;
    entityType: EntityType;
    lastSyncDateTime: string;
    orgID: string;
    tmcName: TMCName;
  }): Promise<IApiResponse> {
    const record: ILastSyncDateTime = {
      orgID,
      tmcName,
      entityType,
      lastSyncDateTime,
      ID: "",
    };
    ctx.user.orgID = orgID;
    ctx.logger.verbose("Creating Last sync", { orgID, lastSyncDateTime, tmcName, entityType });
    const mongo = new MongoLastSync(ctx, ctx.user.orgID);
    const lastSyncRecord = await mongo.createLastSyncRecord(record);
    return ApiResponse.created(lastSyncRecord);
  }

  static async getLastSyncs(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const queryParams = request.queryParams ?? {};

    const allowedQueryParams = new Set(["tmcname", "entitytype", "orgid"]);
    for (const param in queryParams) {
      if (!allowedQueryParams.has(param)) {
        return ApiResponse.invalidParameter(param);
      }
    }

    return await TMCLastSync.getMongoLastSync(ctx, {
      tmcName: queryParams.tmcname as TMCName,
      orgID: queryParams.orgid,
      entityType: queryParams.entitytype as EntityType,
    });
  }

  static async getLastSync(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = request.pathParams?.orgID;
    if (!orgID) {
      throw ApiResponse.parameterRequired("orgID");
    }
    const tmcName = request.pathParams?.tmcName;
    if (!tmcName) {
      throw ApiResponse.parameterRequired("tmcName");
    }

    const { queryParams } = request;

    return queryParams?.entity
      ? TMCLastSync.getMongoLastSyncByOrg({
          ctx,
          orgID,
          tmcName: tmcName as TMCName,
          entityType: queryParams.entity as EntityType,
        })
      : TMCLastSync.getMongoLastSyncByOrg({ ctx, orgID, tmcName: tmcName as TMCName });
  }

  static async getMongoLastSync(
    ctx: IContext,
    queryParams: IFindLastSyncParams,
  ): Promise<IApiResponse> {
    ctx.user.orgID = "synthetic";
    const lastSync = await TMCLastSync.queryGetMongoLastSync({
      ctx,
      // @ts-expect-error TS2345
      orgID: queryParams.orgID,
      // @ts-expect-error TS2345
      tmcName: queryParams.tmcName,
      entityType: queryParams.entityType,
    });
    if (!lastSync?.length) {
      return ApiResponse.notFound();
    }

    return ApiResponse.ok(lastSync);
  }

  static async getMongoLastSyncByOrg({
    ctx,
    orgID,
    tmcName,
    entityType,
  }: {
    ctx: IContext;
    orgID: string;
    tmcName: TMCName;
    entityType?: EntityType;
  }): Promise<IApiResponse> {
    ctx.user.orgID = orgID;
    const lastSync = await TMCLastSync.queryGetMongoLastSync({ ctx, orgID, tmcName, entityType });
    if (!lastSync?.length) {
      return ApiResponse.notFound();
    }

    return ApiResponse.ok(lastSync);
  }

  static async queryGetMongoLastSync({
    ctx,
    orgID,
    tmcName,
    entityType,
  }: {
    ctx: IContext;
    orgID: string;
    tmcName: TMCName;
    entityType?: EntityType;
  }): Promise<ILastSyncDateTime[] | null> {
    ctx.user.orgID = orgID;
    const query: IFindLastSyncParams = {
      tmcName,
      orgID,
      entityType,
    };
    if (entityType) {
      ctx.logger.verbose(
        `Getting the lastSync date-time for ${entityType} entity in org, ${orgID}`,
      );
      query.entityType = entityType;
    } else {
      ctx.logger.verbose(`Getting the lastSync date-time for all entities in org, ${orgID}`);
    }

    const mongo = new MongoLastSync(ctx, ctx.user.orgID);
    ctx.logger.verbose("Getting last sync data", query);
    const lastSync = await mongo.getLastSyncDateTime(query);
    ctx.logger.verbose("Last sync is", { lastSync, query, orgID });
    return lastSync;
  }

  static async patchLastSync(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = request.pathParams?.orgID;
    if (!orgID) {
      throw ApiResponse.parameterRequired("orgID");
    }
    const tmcName = request.pathParams?.tmcName;
    if (!tmcName) {
      throw ApiResponse.parameterRequired("tmcName");
    }
    const entityType = request.pathParams?.entityType;
    if (!entityType) {
      throw ApiResponse.parameterRequired("entityType");
    }

    const body = request.requestBody;

    let operations: Operation[];
    if (Array.isArray(body)) {
      operations = body;
    } else if (_.isObjectLike(body)) {
      operations = [body];
    } else {
      ctx.logger.error("PATCH contains invalid body", { body });
      return ApiResponse.invalidRequest("Malformed PATCH body provided");
    }

    return TMCLastSync.patchMongoLastSync({
      ctx,
      orgID,
      tmcName: tmcName as TMCName,
      entityType: entityType as EntityType,
      operations,
    });
  }

  static async patchMongoLastSync({
    ctx,
    orgID,
    tmcName,
    entityType,
    operations,
  }: {
    ctx: IContext;
    entityType: EntityType;
    operations: Operation[];
    orgID: string;
    tmcName: TMCName;
  }): Promise<IApiResponse> {
    ctx.user.orgID = orgID;
    const mongo = new MongoLastSync(ctx, ctx.user.orgID);
    const query: IFindLastSyncParams = {
      orgID,
      tmcName,
      entityType,
    };

    const lastSyncs = (await mongo.getLastSyncDateTime(query)) ?? [];

    if (!lastSyncs.length) {
      const record: ILastSyncDateTime = {
        orgID,
        tmcName,
        entityType,
        lastSyncDateTime: null,
        ID: "",
      };

      const lastSyncRecord = await mongo.createLastSyncRecord(record);
      lastSyncs.push(lastSyncRecord);
    }

    const [origLastSync] = lastSyncs;
    const lastSync = structuredClone(origLastSync);

    if (!lastSync) {
      return ApiResponse.invalidRequest("Missing last sync");
    }

    ctx.logger.verbose("Patching the requested lastSync record.");
    try {
      applyPatch<ILastSyncDateTime>(lastSync, operations, true, true, true);
    } catch (err) {
      // @ts-expect-error TS18046
      return ApiResponse.invalidRequest(err.message);
    }

    const protectedFields = ["ID", "tmcName", "entityType"];
    for (const prop of protectedFields) {
      if (lastSync?.[prop] !== origLastSync?.[prop]) {
        return ApiResponse.invalidRequest(`Cannot modify ${prop}`);
      }
    }

    const now = new Date().toISOString();
    if (lastSync?.lastSyncDateTime && lastSync.lastSyncDateTime > now) {
      return ApiResponse.invalidRequest("Cannot update to the future date");
    }

    const updatedLastSyncDateTime = await mongo.upsertLastSync(lastSync);
    return ApiResponse.ok(updatedLastSyncDateTime);
  }
}
