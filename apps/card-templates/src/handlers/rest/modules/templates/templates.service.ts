import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";

import { DBLimitRule, ICardTemplatesSchema } from "@core/card-templates-sdk";
import { CardBehavior, TCardBehavior } from "@core/cards-sdk";
import {
  AccessChecker,
  CIDError,
  Permissions,
  RoleCode,
  Time,
  Utils,
  type Permission,
} from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import {
  AppLogger,
  CardsService,
  ContextDto,
  OrganizationsService,
  SQSClientService,
} from "@core/nestjs-shared";
import { ComdataAPINest } from "@core/processor-client";

import {
  LimitDto,
  PatchOperation,
  RestrictDto,
  RulesDto,
  TemplateDto,
  UpdateableTemplateDto,
} from "./dto/templates.dto";
import { TemplatesRepository } from "./templates.repository";

@Injectable()
export class TemplatesService {
  // eslint-disable-next-line max-params
  constructor(
    private readonly templatesRepository: TemplatesRepository,
    private readonly logger: AppLogger,
    private readonly sqsClient: SQSClientService,
    private readonly organizationsService: OrganizationsService,
    private readonly cardsService: CardsService,
    private readonly metricsService: MetricsService,

    @Inject("FEATURE_FLAGS")
    private readonly featureFlags: () => LaunchDarklyClient,

    @Inject("COMDATA_API")
    private readonly comdataAPI: (ctx: ContextDto) => ComdataAPINest,
  ) {}

  async addEntity(ctx: ContextDto, template: UpdateableTemplateDto): Promise<string> {
    const { orgID, roles, permissions } = ctx.user;

    // Check user permissions
    const hasCardsAdminAccess = AccessChecker.callerHasAccess(
      { roles: roles as RoleCode[], permissions: permissions as Permission[] },
      { roles: [RoleCode.FM], permissions: [Permissions.cards.edit] },
    );

    if (!hasCardsAdminAccess) {
      throw new Error("User does not have the required permissions to add a program.");
    }

    // Generate a unique ID for the new entity
    const ID = Utils.newID();

    // Process rules if they exist
    const restrictionRule = template.rules?.restrict;
    const limitRules = template.rules?.limit;
    const restrictionRulesObj = restrictionRule ? this.flattenRestrictions(restrictionRule) : {};
    const processedLimitRules = limitRules ? this.processLimitRules(limitRules) : undefined;

    // Prepare the entity to be added
    const entity = {
      PK: `ORG#${orgID}`,
      SK: `ID#${ID}`,
      "GSI1-SK": `TYPE#${template.cardBehavior.toLocaleUpperCase()}#DEFAULT#${String(
        template.isDefault,
      ).toLocaleUpperCase()}#NAME#${template.name.toLocaleUpperCase()}#ID#${ID}`,
      "GSI2-SK": `NAME#${template.name.toLocaleUpperCase()}#ID#${ID}`,
      name: template.name,
      description: template.description || null,
      isDefault: template.isDefault || false,
      areRulesEnabled: template.rules?.enabled || false,
      cadence: template.cadence,
      cardLimit: template.cardLimit || null,
      dailyLimit: template.dailyLimit || null,
      transactionLimit: template.transactionLimit || null,
      type: template.cardBehavior,
      ...restrictionRulesObj,
      limitRules: processedLimitRules || undefined,
    };

    // Save the entity to the repository
    await this.templatesRepository.entity.put(entity);

    return ID;
  }

  async entityExists(ctx: ContextDto, cardTemplateId: string): Promise<boolean> {
    const { orgID } = ctx.user;

    const getParams = {
      PK: `ORG#${orgID}`,
      SK: `ID#${cardTemplateId}`,
    };

    const entity = (await this.templatesRepository.entity.get<ICardTemplatesSchema>(getParams)) as {
      Item?: ICardTemplatesSchema;
    };
    return !!entity?.Item;
  }

  async getEntityById(ctx: ContextDto, id: string) {
    const { orgID } = ctx.user;
    const PK = `ORG#${orgID}`;
    const sk = `ID#${id}`;
    const response = await this.templatesRepository.table.query<ICardTemplatesSchema>(PK, {
      eq: sk,
    });
    const data = response.Items?.map((i) => this.formatResponse(i));
    return (data ?? []) as TemplateDto[];
  }

  async getEntities({
    ctx,
    prefix,
    onlyBasicAttributes = false,
  }: {
    ctx: ContextDto;
    onlyBasicAttributes?: boolean;
    prefix?: string;
  }) {
    try {
      const response = await this.templatesRepository.getEntitiesByOrgAndName({
        ctx,
        prefix,
        onlyBasicAttributes,
      });
      const data = onlyBasicAttributes
        ? response.items?.map((item) => ({
            ID: Utils.parseHashStringToObject(item.SK).ID!,
            name: item.name,
            isDefault: item.isDefault,
            cardBehavior: item.type,
          })) || []
        : response.items?.map((i) => this.formatResponse(i));
      return {
        items: data as TemplateDto[],
        totalCount: response?.totalCount,
      };
    } catch (error) {
      this.logger.error(ctx, "Error querying DynamoDB.", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error instanceof HttpException
        ? error
        : new HttpException("Failed to retrieve card templates.", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async getTemplatesByIds(ctx: ContextDto, templateIDs: string[]): Promise<TemplateDto[]> {
    const { orgID } = ctx.user;

    try {
      const response = await this.templatesRepository.batchGetEntities(orgID, templateIDs);

      if (!response?.length) {
        return [];
      }

      const templates = response.map((item) => this.formatResponse(item as ICardTemplatesSchema));

      return templates;
    } catch (error) {
      this.logger.error(ctx, "Error fetching card templates by IDs.", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw new HttpException("Failed to fetch card templates.", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async validateNameUniqueness(ctx: ContextDto, name: string): Promise<void> {
    const { orgID } = ctx.user;

    if (name.toLocaleLowerCase().trim() === "no template") {
      throw new HttpException(
        `A template with the name '${name}' not allowed.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const PK = `ORG#${orgID}`;
    const skPrefix = `NAME#${name.toUpperCase()}`;

    const response = await this.templatesRepository.table.query<ICardTemplatesSchema>(PK, {
      index: "GSI2",
      eq: skPrefix,
    });
    if (response.Items && response.Items.length > 0) {
      throw new HttpException(
        `A template with the name '${name}' already exists.`,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  validateLimits(data: UpdateableTemplateDto): void {
    if (data.cardBehavior === CardBehavior.singleTransaction) {
      // Ensure no Daily/Transaction limits for Single-purchase Virtual Cards
      if (data.dailyLimit || data.transactionLimit) {
        throw new HttpException(
          "Single-purchase Virtual Card templates cannot have Daily or Transaction limits.",
          HttpStatus.BAD_REQUEST,
        );
      }

      // Validate that rules.limit does not contain daily/transaction limits
      if (data.rules?.limit) {
        for (const rule of data.rules.limit) {
          if (rule.dailyLimit || rule.transactionLimit) {
            throw new HttpException(
              "Single-purchase Virtual Card templates cannot have Daily or Transaction limits in rules.",
              HttpStatus.BAD_REQUEST,
            );
          }
        }
      }
      return;
    }

    // Validate Daily Limit
    if (data.dailyLimit && data.cardLimit && data.dailyLimit >= data.cardLimit) {
      throw new HttpException(
        "Daily limit must be less than the Total Card Limit.",
        HttpStatus.BAD_REQUEST,
      );
    }

    // Validate Single Transaction Limit
    if (data.transactionLimit) {
      if (data.cardLimit && data.transactionLimit >= data.cardLimit) {
        throw new HttpException(
          "Single transaction limit must be less than the Total Card Limit.",
          HttpStatus.BAD_REQUEST,
        );
      }
      if (data.dailyLimit && data.transactionLimit >= data.dailyLimit) {
        throw new HttpException(
          "Single transaction limit must be less than the Daily Limit.",
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    // Validate Rules
    if (data.rules?.limit) {
      for (const rule of data.rules.limit) {
        const { cardLimit, dailyLimit, transactionLimit } = rule;

        // Validate Daily Limit in rules
        if (dailyLimit && cardLimit && dailyLimit >= cardLimit) {
          throw new HttpException(
            "Daily limit in rules must be less than the Total Card Limit.",
            HttpStatus.BAD_REQUEST,
          );
        }

        // Validate Transaction Limit in rules
        if (transactionLimit) {
          if (cardLimit && transactionLimit >= cardLimit) {
            throw new HttpException(
              "Single transaction limit in rules must be less than the Total Card Limit.",
              HttpStatus.BAD_REQUEST,
            );
          }
          if (dailyLimit && transactionLimit >= dailyLimit) {
            throw new HttpException(
              "Single transaction limit in rules must be less than the Daily Limit.",
              HttpStatus.BAD_REQUEST,
            );
          }
        }
      }
    }
  }

  validateUniqueMccsAndGroups(limitRules: LimitDto[]): void {
    const mccSet = new Set<string>();
    const mccGroupSet = new Set<string>();

    for (const rule of limitRules) {
      // Check for duplicate MCCs
      if (rule.mccs) {
        for (const mcc of rule.mccs) {
          if (mccSet.has(mcc)) {
            throw new HttpException(
              `Duplicate MCC "${mcc}" found across spending limit rules.`,
              HttpStatus.BAD_REQUEST,
            );
          }
          mccSet.add(mcc);
        }
      }

      // Check for duplicate MCC Groups
      if (rule.mccGroups) {
        for (const group of rule.mccGroups) {
          const groupKey = `${group.ID}:${group.code}`;
          if (mccGroupSet.has(groupKey)) {
            throw new HttpException(
              `Duplicate MCC Group "${groupKey}" found across spending limit rules.`,
              HttpStatus.BAD_REQUEST,
            );
          }
          mccGroupSet.add(groupKey);
        }
      }
    }
  }

  async unsetDefaultTemplate(ctx: ContextDto, type: TCardBehavior): Promise<void> {
    const { orgID } = ctx.user;

    const PK = `ORG#${orgID}`;
    const skPrefix = `TYPE#${type.toLocaleUpperCase()}#DEFAULT#TRUE`;

    const response = await this.templatesRepository.table.query<ICardTemplatesSchema>(PK, {
      index: "GSI1",
      beginsWith: skPrefix,
    });

    for (const cardTemplate of response.Items || []) {
      this.logger.verbose(ctx, `Updating existing default template: ${cardTemplate.SK}`);

      // Update the existing template's isDefault to false
      const updateParams = {
        ...cardTemplate,
        "GSI1-SK": `TYPE#${type.toLocaleUpperCase()}#DEFAULT#FALSE#NAME#${cardTemplate.name.toLocaleUpperCase()}#ID#${
          Utils.parseHashStringToObject(cardTemplate.SK).ID
        }`,
        isDefault: false,
        modifiedAt: Time.now(),
      };

      await this.templatesRepository.entity.put(updateParams);
    }
  }

  transformToDynamoDbSchema(
    ctx: ContextDto,
    cardTemplateId: string,
    entity: Partial<TemplateDto>,
  ): ICardTemplatesSchema {
    const { orgID } = ctx.user;

    const restrictionRule = entity.rules?.restrict;
    const limitRules = entity.rules?.limit;
    const restrictionRulesObj = restrictionRule ? this.flattenRestrictions(restrictionRule) : {};
    const processedLimitRules = limitRules ? this.processLimitRules(limitRules) : undefined;

    return {
      PK: `ORG#${orgID}`,
      SK: `ID#${cardTemplateId}`,
      "GSI1-SK": `TYPE#${entity.cardBehavior?.toLocaleUpperCase()}#DEFAULT#${String(
        entity.isDefault,
      ).toLocaleUpperCase()}#NAME#${entity.name?.toLocaleUpperCase()}#ID#${cardTemplateId}`,
      "GSI2-SK": `NAME#${entity.name?.toLocaleUpperCase()}#ID#${cardTemplateId}`,
      name: entity.name || "",
      description: entity?.description,
      isDefault: entity.isDefault || false,
      areRulesEnabled: entity.rules?.enabled || false,
      cadence: entity.cadence,
      cardLimit: entity?.cardLimit,
      dailyLimit: entity?.dailyLimit,
      transactionLimit: entity?.transactionLimit,
      type: entity.cardBehavior!,
      ...restrictionRulesObj,
      limitRules: processedLimitRules,
      createdAt: entity.createdAt || "",
      modifiedAt: Time.now(),
    };
  }

  formatResponse(rawData: ICardTemplatesSchema): TemplateDto {
    // Initialize rules object
    const rules: RulesDto = {
      enabled: rawData.areRulesEnabled,
      restrict: undefined,
      limit: [],
    };

    // Process restriction rules for "allow" or "deny" types
    if (rawData.restrictionType) {
      rules.restrict = {
        controlType: rawData.restrictionType,
        mccs: rawData.restrictionMccs ? rawData.restrictionMccs.split(",") : [],
        mccGroups: rawData.restrictionMccGroups
          ? rawData.restrictionMccGroups.split(",").map((group: string) => {
              const [groupID, groupCode] = group.split(":");
              return {
                ID: groupID,
                code: groupCode,
              };
            })
          : [],
      };
    }

    // Process limit rules for "spendingLimit" type
    if (rawData.limitRules) {
      const parsedLimitRules: DBLimitRule[] = rawData.limitRules;
      rules.limit = parsedLimitRules.map((rule: DBLimitRule) => ({
        controlType: "spendingLimit",
        cardLimit: rule.cardLimit,
        dailyLimit: rule.dailyLimit,
        transactionLimit: rule.transactionLimit,
        mccs: rule.mccs ? rule.mccs.split(",") : [],
        mccGroups:
          rule.mccGroups?.map((group) => ({
            ID: group.ID,
            code: group.code,
          })) || [],
      }));
    }

    // Map the raw data to the TemplateDto structure
    const transformedData = {
      ID: Utils.parseHashStringToObject(rawData.SK).ID,
      orgID: Utils.parseHashStringToObject(rawData.PK).ORG,
      name: rawData.name,
      description: rawData?.description,
      isDefault: rawData.isDefault,
      cardBehavior: rawData.type,
      cadence: rawData?.cadence,
      cardLimit: rawData?.cardLimit,
      dailyLimit: rawData?.dailyLimit,
      transactionLimit: rawData?.transactionLimit,
      rules,
      createdAt: rawData.createdAt,
      modifiedAt: rawData.modifiedAt,
    };

    // Convert the plain object into a TemplateDto instance
    return plainToInstance(TemplateDto, transformedData);
  }

  async deleteEntity(ctx: ContextDto, cardTemplateId: string): Promise<void> {
    if (ctx.user.roles.includes("CR") && !Utils.isUUID(ctx.user.orgID)) {
      throw new Error("orgid query parameter is required for CR user");
    }
    const { orgID } = ctx.user;
    const deleteParams = {
      PK: `ORG#${orgID}`,
      SK: `ID#${cardTemplateId}`,
    };
    await this.templatesRepository.entity.delete(deleteParams);
  }

  async updateEntity(
    ctx: ContextDto,
    cardTemplateId: string,
    updatedEntity: Partial<TemplateDto>,
  ): Promise<void> {
    const { orgID } = ctx.user;
    const PK = `ORG#${orgID}`;
    const SK = `ID#${cardTemplateId}`;

    const updateParams = {
      PK,
      SK,
      ...updatedEntity,
      modifiedAt: Time.now(),
    };

    await this.templatesRepository.entity.put(updateParams);
  }

  applyPatchOperation(entity: Partial<TemplateDto>, operation: PatchOperation): void {
    const keys = operation.path.split(".");

    let target = entity;

    for (const [i, key] of keys.entries()) {
      if (i === keys.length - 1) break;

      if (!(key in target)) {
        if (operation.op === "add") {
          target[key] = {};
        } else {
          throw new HttpException(`Path ${operation.path} does not exist`, HttpStatus.BAD_REQUEST);
        }
      }
      target = target[key];
    }

    const lastKey = keys.at(-1);
    if (operation.op === "add" || operation.op === "replace") {
      target[lastKey!] = operation.value;
    } else if (operation.op === "remove") {
      delete target[lastKey!];
    }
  }

  removePatchOperation(entity: Partial<TemplateDto>, path: string): void {
    const keys = path.split(".");
    let target = entity;

    for (const [i, key] of keys.entries()) {
      if (i === keys.length - 1) break;

      if (!(key in target)) {
        throw new HttpException(`Path ${path} does not exist`, HttpStatus.BAD_REQUEST);
      }
      target = target[key];
    }

    const lastKey = keys.at(-1);
    if (!(lastKey! in target)) {
      throw new HttpException(`Path ${path} does not exist`, HttpStatus.BAD_REQUEST);
    }
    delete target[lastKey!];
  }

  // Prepare restriction and limit rule processing
  flattenRestrictions(rule: RestrictDto) {
    const restrictionMccs = rule.mccs?.join(",") || null;
    const restrictionMccGroups =
      rule?.mccGroups?.map((group) => `${group.ID}:${group.code}`).join(",") || null;

    return {
      restrictionType: rule.controlType,
      restrictionMccs,
      restrictionMccGroups,
    };
  }

  processLimitRules(rules: LimitDto[]) {
    const rulesArr = rules.map((rule) => {
      const processedRule = {
        cardLimit: rule?.cardLimit || undefined,
        dailyLimit: rule?.dailyLimit || undefined,
        transactionLimit: rule?.transactionLimit || undefined,
        mccs: rule?.mccs?.join(",") || null,
        mccGroups: rule?.mccGroups || [],
      };

      // Filter out undefined values from each rule object
      return Object.fromEntries(
        Object.entries(processedRule).filter(([_, value]) => value !== undefined),
      );
    });

    return rulesArr;
  }

  validatePatchOperation(path: string, value: unknown): boolean {
    const allowedValuesMap = {
      "rules.restrict.controlType": ["allow", "deny"],
      cardBehavior: [CardBehavior.customCycle, CardBehavior.singleTransaction],
      isDefault: [true, false],
    };

    if (path in allowedValuesMap) {
      const allowedValues = allowedValuesMap[path];
      return Array.isArray(allowedValues)
        ? allowedValues.includes(value)
        : typeof value === allowedValues;
    }

    return true;
  }
}
