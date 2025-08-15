import _ from "lodash";

import { Users, type ISpenderWithName } from "@core/center-sdk";
import {
  ApiResponse,
  Constraints,
  Utils,
  type Api,
  type IContext,
  type IDependencies,
  type IUser,
} from "@core/common";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { ImportCostCenters } from "./importCostCenters";
import { Mongo } from "./mongo";
import type { ICostCenter } from "./Types";

export class API extends LambdaApi {
  constructor(dependencies?: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("POST", "/v3.0", this.createCostCenter.bind(this));
    this.on("GET", "/v3.0", this.getCostCenters.bind(this));
    this.on("POST", "/v3.0/batch/get", this.getBatchOfCostCenters.bind(this));
    this.on("GET", "/v3.0/private", this.getCostCenters.bind(this));
    this.on("GET", "/v3.0/me", this.getCostCenterForUser.bind(this));
    this.on("GET", "/v3.0/{costCenterID}", this.getCostCenter.bind(this));
    this.on("PUT", "/v3.0/{costCenterID}", this.replaceCostCenter.bind(this));
    this.on("PATCH", "/v3.0/{costCenterID}", this.updateCostCenter.bind(this));
    this.on("DELETE", "/v3.0/{costCenterID}", this.deleteCostCenter.bind(this));
    this.on("POST", "/v3.0/{costCenterID}/spenders", this.addSpender.bind(this));
    this.on("POST", "/v3.0/tmc/private", this.getCostCentersByTmcIds.bind(this));
    this.on("PUT", "/v3.0/{costCenterID}/spenders", this.updateSpendersForCostCenter.bind(this));
    this.on("PUT", "/v3.0/spenders/{userID}", this.updateCostCentersForSpender.bind(this));
    this.on("DELETE", "/v3.0/{costCenterID}/spenders/{userID}", this.removeSpender.bind(this));
    this.on("GET", "/v3.0/uploaduri", this.uploadUri.bind(this));
    this.on("GET", "/v3.0/verifyfile/{filename}", this.verifyFile.bind(this));
    this.on("PUT", "/v3.0/import", this.import.bind(this));
    this.on("GET", "/v3.0/export", this.export.bind(this));
    this.on("PUT", "/v3.0/bulk", this.bulkUpdate.bind(this));
    this.on("DELETE", "/v3.0/cleanUp/{orgID}/private", this.cleanUpPrivate.bind(this));
  }

  private async createCostCenter(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const body = request.requestBody;

    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostCostCenterRequest,
    );
    if (errors.length !== 0) return ApiResponse.invalidRequest(errors[0].message);

    // For now we want to support both parentID and parentCostCenterID in the POST request, once all API users migrate to start using parentID we will deprecate parentCostCenterID
    const parentCostCenterID = _.get(body, "parentID", _.get(body, "parentCostCenterID")) as string;

    if (parentCostCenterID) {
      const isParentCostCenterExists = await Mongo.isCostCenterExists(ctx, {
        orgID,
        ID: parentCostCenterID,
      });

      if (!isParentCostCenterExists) {
        return ApiResponse.invalidRequest("Parent cost center does not exist.");
      }
    } else {
      // Make sure there is no other root cost center, or that the specified parent cost center exists.
      const isRootCostCenterExists = await Mongo.isRootCostCenterExists(ctx, orgID);
      if (isRootCostCenterExists) {
        return ApiResponse.invalidRequest("Root already exists.");
      }
    }

    // Make sure this isn't a duplicate.
    const isCostCenterExists = await Mongo.isCostCenterExists(ctx, {
      orgID,
      name: body.name,
      parentID: parentCostCenterID,
    });

    if (isCostCenterExists)
      return ApiResponse.invalidRequest("The specified cost center already exists.");

    const costCenterID = Utils.newID();
    const costCenter = {
      ID: costCenterID,
      archived: false,
      externalID: body.externalID,
      name: body.name.trim(),
      parentID: parentCostCenterID,
      spenders: [],
      integrationInfo: body.integrationInfo || null,
    } as ICostCenter;

    await Mongo.createCostCenter(ctx, orgID, costCenter);
    return ApiResponse.ok({ ID: costCenterID });
  }

  private async getBatchOfCostCenters(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const paginated = Utils.asBool(_.get(request.queryParams, "paginated", "false"));
    const onlyCount = Utils.asBool(_.get(request.queryParams, "count", "false"));
    const archived = Utils.asBool(_.get(request.queryParams, "archived", "true"));
    const includeSpenders = Utils.asBool(
      _.defaultTo(_.get(request.queryParams, "includeSpenders"), "false"),
    );

    const costCenterIDs = request.requestBody;
    if (!costCenterIDs || costCenterIDs.length === 0) {
      return ApiResponse.invalidRequest(
        "List of cost center IDs is missing from the request body.",
      );
    }

    if (onlyCount) {
      const count = await Mongo.getCostCentersCount(ctx, orgID, archived);
      return ApiResponse.ok({ count });
    }

    if (paginated) {
      //
      const limitParam: string = _.get(request, "queryParams.limit", "25");
      let limit = Number.parseInt(limitParam);
      if (Number.isNaN(limit)) limit = 25;
      if (limit < 1) limit = 1;

      const previous = request.queryParams?.previous;
      const next = request.queryParams?.next;

      const res = await Mongo.getPaginatedCostCenters(ctx, {
        orgID,
        limit,
        archived,
        previous,
        next,
      });

      return ApiResponse.ok(res);
    }

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived,
      costCenterIDs,
      includeSpenders,
    });

    return ApiResponse.ok(costCenters);
  }

  private async getCostCentersByTmcIds(request: Api.IRequest, ctx: IContext) {
    const orgID = request.queryParams?.orgid;
    const tmc = request.queryParams?.tmc;
    if (!orgID) return ApiResponse.invalidRequest("Org id cannot be empty.");
    if (!tmc) return ApiResponse.invalidRequest("TMC cannot be empty.");
    if (!request.requestBody) return ApiResponse.requestBodyRequired();
    if (_.isEmpty(request.requestBody))
      return ApiResponse.invalidRequest("Request body cannot be an empty object.");

    const ids = request.requestBody?.ids;
    if (!ids?.length) return ApiResponse.invalidRequest("Ids cannot be empty.");

    const res = await Mongo.getCostCentersByTmcIds(ctx, {
      orgID,
      ids,
      tmc,
    });
    return ApiResponse.ok(res);
  }

  private async getCostCenters(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const paginated = Utils.asBool(_.get(request.queryParams, "paginated", "false"));
    const onlyCount = Utils.asBool(_.get(request.queryParams, "count", "false"));
    const archived = Utils.asBool(_.get(request.queryParams, "archived", "true"));
    const includeSpenders = Utils.asBool(
      _.defaultTo(_.get(request.queryParams, "includeSpenders"), "false"),
    );
    const includeIntegrationInfo = Utils.asBool(
      _.defaultTo(_.get(request.queryParams, "includeIntegrationInfo"), "false"),
    );
    const costCenterIdParam = _.get(request.queryParams, "costcenterid", null);
    const applyConstraints = _.get(request.queryParams, "applyconstraints", null);
    const searchString = request?.queryParams?.searchString ?? "";
    const pagination = Utils.asBool(request?.queryParams?.pagination || "false");
    const spenderID = request.queryParams?.spenderid ?? request.queryParams?.userid;
    const usersConstraints =
      applyConstraints === "users" ? Constraints.getConstraintsData(ctx, "UsersMapping") : null;
    const usersConstraintsList = usersConstraints?.list || null;
    let costCenterIDs = costCenterIdParam?.split(",").filter((id) => !!id) || [];

    if (usersConstraintsList?.length) {
      costCenterIDs = _.intersection(costCenterIDs, usersConstraintsList);
      if (costCenterIDs.length === 0) {
        costCenterIDs = usersConstraintsList;
      }
    }

    if (onlyCount) {
      const count = await Mongo.getCostCentersCount(ctx, orgID, archived);
      return ApiResponse.ok({ count });
    }

    if (paginated) {
      const limitParam: string = _.get(request, "queryParams.limit", "25");
      let limit = Number.parseInt(limitParam);
      if (Number.isNaN(limit)) limit = 25;
      if (limit < 1) limit = 1;

      const previous = request.queryParams?.previous;
      const next = request.queryParams?.next;

      const res = await Mongo.getPaginatedCostCenters(ctx, {
        orgID,
        limit,
        archived,
        previous,
        next,
        searchString,
      });

      return ApiResponse.ok(res);
    }

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived,
      spenderID,
      costCenterIDs,
      includeSpenders,
      includeIntegrationInfo,
      searchString,
    });

    if (pagination && request?.requestURI) {
      const limitParam = request?.queryParams?.limit ?? "";
      let limit = Number.parseInt(limitParam);
      if (Number.isNaN(limit)) limit = 25;
      if (limit < 1) limit = 1;

      return ApiResponse.pagedCollection(request.requestURI, costCenters, limit, ctx);
    }

    return ApiResponse.ok(costCenters);
  }

  private async getCostCenterForUser(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);

    const { orgID, ID: userID } = ctx.user;
    const archived = Utils.asBool(_.get(request.queryParams, "archived", "true"));

    const costCenters = await Mongo.getCostCentersForUser(ctx, {
      orgID,
      userID,
      archived,
    });

    costCenters.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    return ApiResponse.ok(costCenters);
  }

  private async getCostCenter(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const costCenterID = _.get(request, "pathParams.costCenterID")!;
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    const costCenter = await Mongo.getCostCenter(ctx, orgID, costCenterID);
    if (!costCenter) {
      return ApiResponse.notFound();
    }

    costCenter.spendersWithNames = await API.getSpendersWithNames(ctx, orgID, costCenter);

    return ApiResponse.ok(costCenter);
  }

  private static async getSpendersWithNames(
    ctx: IContext,
    orgID: string,
    costCenter: ICostCenter,
  ): Promise<ISpenderWithName[]> {
    const spenderIDs = costCenter.spenders ?? [];
    if (spenderIDs.length === 0) {
      return [];
    }

    const spenders: Pick<IUser, "ID" | "firstName" | "lastName">[] =
      await Users.getBatchUsers_private(ctx, {
        userIDs: spenderIDs,
        orgID,
        properties: ["ID", "firstName", "lastName"],
        includeArchived: true,
      });

    const spendersByID = _.keyBy(spenders, "ID");

    return spenderIDs.map((spenderID) => {
      const spender = spendersByID[spenderID];

      return {
        ID: spenderID,
        fullName: spender ? `${spender.firstName} ${spender.lastName}` : "UNKNOWN USER",
      };
    });
  }

  private replaceCostCenter() {
    return ApiResponse.notImplemented();
  }

  private async updateCostCenter(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const costCenterID = _.get(request, "pathParams.costCenterID")!;
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    if (!request.requestBody) return ApiResponse.requestBodyRequired();
    if (_.isEmpty(request.requestBody))
      return ApiResponse.invalidRequest("Request body cannot be an empty object.");
    const validationResult = Validators.SchemaValidator.validate(
      _.get(request, "requestBody"),
      ctx.params?.OpenAPI.definitions.PatchCostCenterRequest,
    );

    if (!_.isEmpty(validationResult)) {
      // pretty up response if archived is rejected
      let message = validationResult[0].stack;
      message = message.replace("[object Object]", ""); // no value in this
      message = message.replace("is of prohibited type", "is prohibited");
      const match = message.match(/instance\.([a-z0-9]+)/); // replace instance.xxx with xxx
      if (match && match.length > 1) {
        message = message.replace(match[0], match[1]);
      }
      return ApiResponse.invalidRequest(message);
    }

    const costCenter = await Mongo.getCostCenter(ctx, orgID, costCenterID);
    if (!costCenter) return ApiResponse.notFound();

    const data = _.get(request, "requestBody");
    data.ID = costCenterID;

    const isArchived = costCenter.archived;
    if (
      (Object.prototype.hasOwnProperty.call(data, "archived") && data.archived && isArchived) ||
      (!Object.prototype.hasOwnProperty.call(data, "archived") && isArchived)
    ) {
      const err = `Invalid request. Cost center ${costCenter.ID} is archived. Please reactivate this cost center in order to edit it...`;
      return ApiResponse.invalidRequest(err);
    }

    // back compat
    if (data.parentID) {
      data.parentCostCenterID = data.parentID;
      delete data.parentID;
    }

    if (data.parentCostCenterID) {
      // check if parent exists and/or is disabled
      const parentCostCenter = await Mongo.getCostCenter(ctx, orgID, data.parentCostCenterID);
      if (!parentCostCenter || parentCostCenter.archived) {
        return ApiResponse.notFound(`cannot find parentCostCenterID: ${data.parentCostCenterID}`);
      }

      const costCenters = await Mongo.getCostCenters(ctx, {
        orgID,
        archived: false,
      });

      const costCentersMap = _.keyBy(costCenters, "ID");

      const helper = (parentID?: string): boolean => {
        if (_.isNil(parentID)) {
          // checked all the way to the root
          return false;
        }

        if (costCenterID === parentID) {
          // found circular parent
          return true;
        }

        return helper(costCentersMap[parentID]?.parentID);
      };

      const isCircularParent = helper(data.parentCostCenterID);
      if (isCircularParent) {
        return ApiResponse.invalidRequest(
          "Cannot make a descendent of a cost center into the parent of that cost center.",
        );
      }
    }

    // only take what we expect instead of jamming any random provided crap into the record
    const record: Partial<ICostCenter> = {};
    if (Object.prototype.hasOwnProperty.call(data, "parentCostCenterID")) {
      record.parentID = data.parentCostCenterID;
    }
    if (Object.prototype.hasOwnProperty.call(data, "externalID")) {
      record.externalID = data.externalID;
    }
    if (Object.prototype.hasOwnProperty.call(data, "name")) {
      record.name = _.trim(data.name);
    }
    if (Object.prototype.hasOwnProperty.call(data, "archived")) {
      record.archived = data.archived;
    }
    if (Object.prototype.hasOwnProperty.call(data, "integrationInfo")) {
      record.integrationInfo = costCenter.integrationInfo
        ? {
            ...costCenter.integrationInfo,
            ...data.integrationInfo,
          }
        : data.integrationInfo;
    }

    await Mongo.updateCostCenter(ctx, {
      orgID,
      ID: costCenter.ID,
      data: record,
    });

    const updatedCostCenter = Object.assign(costCenter, record);
    return ApiResponse.ok(updatedCostCenter);
  }

  private async deleteCostCenter(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const costCenterID = _.get(request, "pathParams.costCenterID")!;
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: false,
      includeSpenders: true,
    });

    const costCentersMap = _.keyBy(costCenters, "ID");
    const costCenter = costCentersMap[costCenterID];

    //If the cost center exists in the database, then delete it.
    //If not, just return success anyway. We want to be idempotent.
    if (!costCenter) {
      ctx.logger.verbose("Cost center does not exist. We don't need to do anything. Move along.");
      return ApiResponse.noContent();
    }

    // look for attached users and reject if any found
    if (!_.isEmpty(costCenter.spenders)) {
      return ApiResponse.invalidRequest(
        `rejecting attempt to delete cost center ${costCenterID} with ${costCenter.spenders?.length} attached spenders`,
      );
    }

    if (request.dryRun) {
      return ApiResponse.noContent();
    }

    // const parentCostCenter: ICostCenter = costCentersMap[costCenter.parentID];

    //should update children parentID of cost center
    for (const costCenterToUpdate of costCenters) {
      if (costCenterToUpdate.parentID === costCenter.ID && !costCenterToUpdate.archived) {
        await Mongo.updateCostCenter(ctx, {
          orgID,
          ID: costCenterToUpdate.ID,
          data: {
            parentID: costCenter.parentID,
          },
        });
      }
    }
    //arhived cost center and clean spenders
    await Mongo.updateCostCenter(ctx, {
      orgID,
      ID: costCenterID,
      data: { archived: true },
    });

    return ApiResponse.noContent();
  }

  static async sendUpdateSpendersEvent(
    ctx: IContext,
    {
      costCenterID,
      orgID,
      data,
    }: {
      costCenterID: string;
      data: { current: string[]; remove?: string[] };
      orgID: string;
    },
  ) {
    try {
      ctx.logger.verbose("publishing SNS message costcenter-update-spenders");

      const sns = new ctx.params!.SNS!();
      const topic = "eventbus-costcenter-update-spenders";
      const message = JSON.stringify({
        costCenterID,
        orgID,
        data,
      });
      const params: AWS.SNS.PublishInput = {
        TopicArn: `arn:aws:sns:${ctx?.config?.region}:${ctx.accountID}:${topic}-${ctx.env}`,
        Message: message,
        MessageAttributes: {
          slot: {
            DataType: "String",
            StringValue: ctx.alias || "stable",
          },
        },
      };

      await sns.publish(params).promise();
      ctx.logger.verbose(`Published sns message for topic: ${topic}`, { message });
    } catch (e) {
      ctx.logger.error("Failed to publish sns message", { error: e });
    }
  }

  private async addSpender(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const costCenterID = _.get(request, "pathParams.costCenterID")!;
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    const userID = _.get(request, "requestBody.userID") as string;

    //TODO: Look up the user to ensure the user exists.
    if (!userID) return ApiResponse.parameterRequired("userID");

    const costCenter = await Mongo.getCostCenter(ctx, orgID, costCenterID);

    if (!costCenter || costCenter.archived) return ApiResponse.notFound();

    if (_.includes(costCenter.spenders, userID)) {
      ctx.logger.verbose(
        "User already exists in cost center. We don't need to do anything. Move along.",
      );
    } else {
      if (!request.dryRun) {
        await Mongo.addUser(ctx, {
          orgID,
          costCenterID,
          userID,
        });

        // @ts-expect-error these parameters don't match signatures
        const data = { current: [...costCenter.spenders, userID] };
        await API.sendUpdateSpendersEvent(ctx, {
          costCenterID,
          orgID,
          data,
        });
      }
    }

    return ApiResponse.noContent();
  }

  private async updateSpendersForCostCenter(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    // @ts-expect-error these parameters don't match signatures
    const costCenterID: string = _.get(request, "pathParams.costCenterID");
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    const spenderIDs: string[] = _.get(request, "requestBody.spenders");

    const errors = Validators.SchemaValidator.validate(
      _.get(request, "requestBody"),
      ctx?.params?.OpenAPI.definitions.PutCostCenterUsersRequest,
    );
    if (!_.isEmpty(errors)) return ApiResponse.invalidRequest(errors[0].message);

    const costCenter = await Mongo.getCostCenter(ctx, orgID, costCenterID);
    if (!costCenter) return ApiResponse.notFound();

    if (!Array.isArray(costCenter.spenders)) {
      ctx.logger.error("Cost center spenders is not an array", { costCenter });
      return ApiResponse.notFound();
    }
    if (
      costCenter.spenders?.length !== spenderIDs.length ||
      _.xor(costCenter.spenders, spenderIDs).length > 0
    ) {
      await Mongo.updateCostCenterSpenders(ctx, {
        orgID,
        costCenterID,
        spenderIDs,
      });

      const data = {
        current: spenderIDs,
        remove: _.difference([...costCenter.spenders], spenderIDs),
      };
      await API.sendUpdateSpendersEvent(ctx, {
        costCenterID,
        orgID,
        data,
      });
    }

    return ApiResponse.noContent();
  }

  private async updateCostCentersForSpender(request: Api.IRequest, ctx: IContext) {
    const errors = Validators.SchemaValidator.validate(
      _.get(request, "requestBody"),
      ctx?.params?.OpenAPI.definitions.PutCostCenterUserRequest,
    );
    if (errors.length !== 0) return ApiResponse.invalidRequest(errors[0].message);

    const { orgID } = ctx.user;
    const costCenterIDs = _.get(request, "requestBody.costCenters") as string[];
    const userID = _.get(request, "pathParams.userID")!;

    if (costCenterIDs.length == 0) {
      return ApiResponse.invalidRequest("User must be a spender in at least one cost center.");
    }

    // Validate cost center IDs
    try {
      const costCenters = await Mongo.getCostCenters(ctx, {
        orgID,
        archived: true,
        costCenterIDs,
        includeSpenders: false,
      });

      if (!costCenters || costCenters.length === 0) return ApiResponse.notFound();
      const costCentersIDsInMongo = new Set(costCenters.map((e) => e.ID));
      costCenterIDs.forEach((id) => {
        if (!costCentersIDsInMongo.has(id)) {
          return ApiResponse.notFound();
        }
      });
    } catch {
      return ApiResponse.notFound();
    }

    let missingCostCenterCount: number | null = null;

    try {
      missingCostCenterCount = await Mongo.updateCostCentersForSpender(ctx, {
        orgID,
        userID,
        costCenterIDs,
        isDryRun: request.dryRun,
      });
    } catch (err) {
      ctx.logger.warn("Cost center not found", { error: err });
    }
    if (missingCostCenterCount === null) return ApiResponse.notFound();

    return missingCostCenterCount == costCenterIDs.length
      ? ApiResponse.notFound()
      : ApiResponse.noContent();
  }

  private async removeSpender(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const costCenterID = _.get(request, "pathParams.costCenterID")!;
    if (!Utils.isUUID(costCenterID)) return ApiResponse.notFound();

    const userID = _.get(request, "pathParams.userID")!;

    //TODO: Look up the user to ensure the user exists.
    if (!userID) return ApiResponse.parameterRequired("userID");

    const costCenter = await Mongo.getCostCenter(ctx, orgID, costCenterID);

    //If the user exists in the cost center, then delete it.
    //If not, just return success anyway. We want to be idempotent.
    if (!costCenter) return ApiResponse.notFound();

    const userInCostCentersCount = await Mongo.countSpenderInCostCenters(ctx, orgID, userID);
    // If user is a spender in only one cost center we will reject the request
    if (userInCostCentersCount < 2) {
      return ApiResponse.invalidRequest("User must be a spender in at least one cost center.");
    }

    if (_.includes(costCenter.spenders, userID)) {
      if (!request.dryRun) {
        await Mongo.removeUser(ctx, {
          orgID,
          costCenterID,
          userID,
        });

        const data = { current: [...costCenter.spenders], remove: [userID] };
        await API.sendUpdateSpendersEvent(ctx, {
          costCenterID,
          orgID,
          data,
        });
      }
    } else {
      ctx.logger.verbose(
        "User is not an spender in the cost center. We don't need to do anything. Move along.",
      );
    }

    return ApiResponse.noContent();
  }

  private async uploadUri(request: Api.IRequest, ctx: IContext) {
    // @ts-expect-error these parameters don't match signatures
    const contentType: string = _.get(request, "queryParams.contenttype");
    // @ts-expect-error these parameters don't match signatures
    const fileName: string = _.get(request, "queryParams.filename");
    if (!contentType) throw ApiResponse.parameterRequired("contenttype");
    if (!fileName) throw ApiResponse.parameterRequired("filename");

    const result = await ImportCostCenters.getCostCentersFileURI(ctx, fileName, contentType);
    ctx.logger.verbose("Cost Centers file URI and FileName for S3: ", { result });
    return ApiResponse.ok(result);
  }

  private async verifyFile(request: Api.IRequest, ctx: IContext) {
    const fileName = request.pathParams?.filename;
    if (!fileName) return ApiResponse.parameterRequired("filename");
    const externalBucket = request.queryParams?.bucket;

    const { hasError, downloadURI } = await ImportCostCenters.updateCostCentersFileData(
      ctx,
      fileName,
      externalBucket,
    );
    // if file have some errors, cloud return link for download file with error and status 400
    if (hasError) {
      const invalidRequestData = {
        message:
          "Invalid request. The file contains invalid data. Please correct the data and try again.",
        downloadURI,
      };
      ctx.logger.error("Validation: Incorrect file data: Return downloadURI for error file", {
        invalidRequestData,
      });
      throw ApiResponse.invalidRequest(invalidRequestData, true);
    }
    return ApiResponse.noContent();
  }

  private async import(request: Api.IRequest, ctx: IContext) {
    const body = _.get(request, "requestBody");
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx?.params?.OpenAPI.definitions.ImportCostCentersRequest,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    const { orgID } = ctx.user;
    const fileName: string = _.get(body, "fileName");
    const deactivateCostCentersNotPresentInFile: boolean = _.get(body, "deactivateExistingItems");
    const bucket: string = _.get(body, "bucket");

    const { hasError, downloadURI, rowCount, rowsWithErrors } =
      await ImportCostCenters.importCostCenters(ctx, {
        orgID,
        fileName,
        deactivateCostCentersNotPresentInFile,
        externalBucket: bucket,
      });

    if (hasError) {
      const invalidRequestData = {
        costCentersCount: rowCount,
        message: "Not all cost centers were imported. Download the error file for details",
        downloadURI,
      };
      ctx.logger.error(`Import: downloadURI for file with errors (${rowsWithErrors} rows)`);
      throw ApiResponse.invalidRequest(invalidRequestData, true);
    }

    return ApiResponse.ok({ costCentersCount: rowCount });
  }

  private async export(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const archived = Utils.asBool(_.get(request.queryParams, "archived", "true"));
    const costCenterIDs = request.queryParams?.costcenterid?.split(",");
    const spenderID = request.queryParams?.spenderid ?? request.queryParams?.userid;

    const costCenters = await Mongo.getCostCenters(ctx, {
      orgID,
      archived,
      spenderID,
      costCenterIDs,
    });

    const headers = [
      {
        key: "name",
        text: "name",
      },
      {
        key: "parentID",
        text: "parent",
      },
      {
        key: "externalID",
        text: "externalid",
      },
    ];

    const csv: string[][] = [];
    // add header
    csv.push(headers.map(({ text }) => text));
    // add cc's data
    costCenters.forEach((cc) => {
      const row = headers.map((header) => {
        let value = cc[header.key] || "";
        if (header.key === "parentID" && value) {
          const parentCC = costCenters.find((center) => center.ID === value);
          value = parentCC?.name ?? "";
        }
        return `"${value.replace(/["]/g, '""')}"`;
      });
      csv.push(row);
    });
    return ApiResponse.ok(csv.join("\n"));
  }

  private async bulkUpdate(request: Api.IRequest, ctx: IContext) {
    try {
      const { orgID } = ctx.user;
      if (!request.requestBody) return ApiResponse.requestBodyRequired();
      if (_.isEmpty(request.requestBody))
        return ApiResponse.invalidRequest("Request body cannot be an empty object.");

      const costCentersData = request.requestBody;
      for (const userID in costCentersData) {
        await Mongo.updateCostCentersForSpender(ctx, {
          orgID,
          userID,
          costCenterIDs: costCentersData[userID],
          isDryRun: false,
        });
      }

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Error during bulk update of cost centers", { error: err });

      return ApiResponse.serverError();
    }
  }

  private async cleanUpPrivate(request: Api.IRequest, ctx: IContext) {
    if (ctx.env === "prod") {
      throw ApiResponse.forbidden();
    }

    const orgID = request.pathParams?.orgID;
    if (!orgID) return ApiResponse.parameterRequired("orgID");

    await Mongo.cleanUpForOrg(ctx, orgID);

    return ApiResponse.noContent();
  }
}
