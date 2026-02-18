import BDB from "bodybuilder";
import _, { isEmpty } from "lodash";

import type { IExpense, IField } from "@core/center-sdk";
import { Utils } from "@core/common";
import {
  ElasticClient as ElasticClientBase,
  type Client,
  type IElasticConfig,
  type RequestParams,
} from "@core/elastic";
import { ConditionOperator, LogicalOperator, type IAction } from "@core/rule-builder";

import type {
  IERuleListItemBase,
  IPolicyRuleRecord,
  IRuleListItem,
  IRuleListItemView,
  RuleType,
} from "./rules";
import { type IRuleItemsResponse, SpecialValues } from "./Types";

const APPROVAL_RULES_INDEX = "approval-rules";

export enum SortOrderDirection {
  asc = "asc",
  desc = "desc",
}

const sortSetting: any[] = [
  { sortableValue: SortOrderDirection.asc },
  { ID: SortOrderDirection.asc },
];

const sortSettingByID: any[] = [{ ID: SortOrderDirection.asc }];

export type IESRuleListItem = IERuleListItemBase & IRuleListItem;

export type IInvalidRuleItems = {
  duplicatedItemHashes: string[];
  invalidItemIDs: string[];
};

type ElasticGetRequestOptions = {
  excludedProperties?: (keyof IPolicyRuleRecord)[];
  includeProperties?: (keyof IPolicyRuleRecord)[];
  limit?: number;
  order?: { direction: SortOrderDirection; field: keyof IPolicyRuleRecord };
  showDeleted?: boolean;
};

export class ElasticClient extends ElasticClientBase {
  public async getRulesByType(
    type: RuleType,
    orgID: string,
    options: ElasticGetRequestOptions = {},
  ): Promise<IPolicyRuleRecord[]> {
    const {
      showDeleted = false,
      includeProperties = [],
      excludedProperties = ["order"],
      order = { field: "order", direction: SortOrderDirection.asc },
      limit = 10000,
    } = options;

    const ctx = this.getCtx();
    try {
      ctx.logger.verbose(`Getting rules by type: ${type} and orgID: ${orgID}`);

      const body = BDB()
        .size(limit)
        .query("term", "type", type)
        .andQuery("term", "orgID", orgID)
        .rawOption("sort", { [order.field]: { order: order.direction } })
        .rawOption("_source", {
          includes: includeProperties,
          // since 'excludes' option has higher priority than 'includes' one
          // when we tries to include only some properties, we have no to exclude any other ones
          excludes: isEmpty(includeProperties) ? excludedProperties : [],
        });

      if (!showDeleted) {
        body.andQuery("term", "isDeleted", false);
      }

      const searchParams: RequestParams.Search = {
        index: APPROVAL_RULES_INDEX,
        body: body.build(),
      };
      const results = await this.Search(searchParams);

      if (results) {
        ctx.logger.verbose(
          `${results.body.hits.total.value} approval rules received by type ${type} from ES.`,
        );
        ctx.logger.verbose(
          `Approval rules response by type ${type} from ES:`,
          _.omit(results, "meta"),
        );

        if (_.isArray(results?.body?.hits?.hits) && !_.isEmpty(results?.body?.hits?.hits)) {
          return results.body.hits.hits.map(({ _source }) => _source);
        }
      }
      return [];
    } catch (err) {
      const msg = `Error on querying elastic for approval rules by type ${type} and orgID: ${orgID}`;
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async getRulesByOrgID(
    orgID: string,
    options: Omit<ElasticGetRequestOptions, "order" | "limit"> = {},
  ): Promise<IPolicyRuleRecord[]> {
    const { showDeleted = false, includeProperties = [], excludedProperties = ["order"] } = options;

    const ctx = this.getCtx();
    try {
      ctx.logger.verbose(`Getting rules by orgID: ${orgID}`);

      const body = BDB()
        .size(10000)
        .query("term", "orgID", orgID)
        .rawOption("sort", { order: { order: SortOrderDirection.asc } })
        .rawOption("_source", {
          includes: includeProperties,
          // since 'excludes' option has higher priority than 'includes' one
          // when we tries to include only some properties, we have no to exclude any other ones
          excludes: isEmpty(includeProperties) ? excludedProperties : [],
        });

      if (!showDeleted) {
        body.andQuery("term", "isDeleted", false);
      }

      const searchParams: RequestParams.Search = {
        index: APPROVAL_RULES_INDEX,
        body: body.build(),
      };
      const results = await this.Search(searchParams);

      if (results) {
        ctx.logger.verbose(
          `${results.body.hits.total.value} approval rules received by orgID ${orgID} from ES.`,
        );
        ctx.logger.verbose(
          `Approval rules response by orgID ${orgID} from ES:`,
          _.omit(results, "meta"),
        );

        if (_.isArray(results?.body?.hits?.hits) && !_.isEmpty(results?.body?.hits?.hits)) {
          return results.body.hits.hits.map(({ _source }) => _source);
        }
      }
      return [];
    } catch (err) {
      const msg = `Error on querying elastic for approval rules by orgID: ${orgID}`;
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async getRuleByID(
    orgID: string,
    ruleID: string,
    options: Omit<ElasticGetRequestOptions, "order" | "limit"> = {},
  ): Promise<IPolicyRuleRecord> {
    const { showDeleted = false, includeProperties = [], excludedProperties = ["order"] } = options;

    const ctx = this.getCtx();
    try {
      ctx.logger.verbose(`Getting Approval Rule by ID: ${ruleID} and orgID: ${orgID}`);

      const body = BDB()
        .size(10000)
        .query("term", "ID", ruleID)
        .andQuery("term", "orgID", orgID)
        .rawOption("_source", {
          includes: includeProperties,
          // since 'excludes' option has higher priority than 'includes' one
          // when we tries to include only some properties, we have no to exclude any other ones
          excludes: isEmpty(includeProperties) ? excludedProperties : [],
        });

      if (!showDeleted) {
        body.andQuery("term", "isDeleted", false);
      }

      const searchParams: RequestParams.Search = {
        index: APPROVAL_RULES_INDEX,
        body: body.build(),
      };
      const results = await this.Search(searchParams);

      if (results) {
        ctx.logger.verbose(
          `ES getting approval rule by ID ${ruleID} response:`,
          _.omit(results, "meta"),
        );

        if (_.isArray(results.body.hits.hits)) {
          return results.body.hits.hits[0]?._source;
        }
      }
      // @ts-expect-error TS2322
      return null;
    } catch (err) {
      const msg = "Error on querying elastic for approval rules";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async getOrderOfLastRuleByType(type: RuleType, orgID: string): Promise<number> {
    const [lastRuleOfType] = await this.getRulesByType(type, orgID, {
      showDeleted: true,
      includeProperties: ["order"], // not needed to load any other properties except 'order'
      order: {
        field: "order",
        direction: SortOrderDirection.desc,
      },
      limit: 1,
    });
    if (!_.isNil(lastRuleOfType) && lastRuleOfType.order) {
      return lastRuleOfType.order;
    }
    return 0;
  }

  public async setRulesOrder(orgID: string, ruleIDs: string[]): Promise<void> {
    const body: any[] = _.flatMap(ruleIDs, (ruleID, index) => [
      {
        update: {
          _index: APPROVAL_RULES_INDEX,
          _id: ruleID,
        },
      },
      { doc: { order: index + 1 } },
    ]);

    await this.BulkWrite({ body, refresh: "wait_for" });
  }

  public async createRule(rule: IPolicyRuleRecord): Promise<IPolicyRuleRecord> {
    this.getCtx().logger.verbose(
      `Indexing rule with ID ${rule.ID} of type ${rule.type} into ElasticSearch.`,
    );
    this.getCtx().logger.verbose(
      `Indexing rule with ID ${rule.ID} of type ${rule.type} into ElasticSearch. Rule: `,
      rule,
    );

    const { body: createdRule } = await this.SaveItem(APPROVAL_RULES_INDEX, rule);
    return createdRule as IPolicyRuleRecord;
  }

  public async updateRule(rule: IPolicyRuleRecord): Promise<IPolicyRuleRecord> {
    const ctx = this.getCtx();

    ctx.logger.verbose(`Updating rule with ID ${rule.ID} of type ${rule.type} into ElasticSearch.`);
    ctx.logger.verbose(
      `Updating rule with ID ${rule.ID} of type ${rule.type} into ElasticSearch. Rule: `,
      rule,
    );

    try {
      const queryBuilder = BDB().rawOption("script", {
        lang: "painless",
        source: "ctx._source = params.ruleBody;",
        params: {
          ruleBody: rule,
        },
      });

      const result = await this.UpdateItem(APPROVAL_RULES_INDEX, rule.ID, queryBuilder.build());
      ctx.logger.verbose(`ES: Updated ${result.body._id} rule.`);
      return rule;
    } catch (error) {
      const msg = "Failed updating rule in ES";
      ctx.logger.error(msg, { error });
      throw new Error(msg);
    }
  }

  public async deleteRule(rule: IPolicyRuleRecord): Promise<void> {
    const ctx = this.getCtx();

    ctx.logger.verbose(`Deleting rule with ID ${rule.ID} of type ${rule.type} from ElasticSearch.`);
    ctx.logger.verbose(
      `Deleting rule with ID ${rule.ID} of type ${rule.type} from ElasticSearch. Rule: `,
      rule,
    );

    try {
      await this.DeleteItem(rule.ID, APPROVAL_RULES_INDEX);
      ctx.logger.verbose(`ES: Deleted ${rule.ID} rule.`);
    } catch (error) {
      const msg = "Failed deleting rule from ES";
      ctx.logger.error(msg, { error });
      throw new Error(msg);
    }
  }

  static generateGetRuleItemsQuery(orgID: string, ruleID: string, offset: string) {
    const bdbQuery = this.getBaseQuery(orgID, ruleID);

    let isReversed = false; // is the offset a previousOffset?
    let sortValues: any[];
    if (offset) {
      const segments = offset
        .split("|")
        .map((item) => (["null", "undefined"].includes(item) ? null : item));
      sortValues = _.take(segments, 2);
      if (segments.length > 2) {
        // 3rd segment contains reversed if this is a "previousOffset"
        // @ts-expect-error TS2533
        isReversed = segments.at(-1).toLowerCase() == "reversed";
      }
      bdbQuery.rawOption("search_after", sortValues);
    }
    sortSetting[0]["sortableValue"] = isReversed ? SortOrderDirection.desc : SortOrderDirection.asc;
    bdbQuery.rawOption("sort", sortSetting);

    return {
      isReversed,
      rawQuery: bdbQuery.build(),
    };
  }

  static encodeOffset(listItem: IRuleListItemView): string {
    // @ts-expect-error TS2345
    const encodedSortableValue = encodeURIComponent(listItem.sortableValue);
    const encodedID = encodeURIComponent(listItem.ID);
    return `${encodedSortableValue}|${encodedID}`;
  }

  public async getRuleItems({
    ruleID,
    offsetParam,
    limit,
    excludedProperties = ["hashes", "orgID"],
  }: {
    ruleID: string;
    excludedProperties?: string[] | null;
    limit?: number;
    offsetParam?: string | null;
  }): Promise<IRuleItemsResponse> {
    const innerLimit = (limit || 0) + 1;
    const ctx = this.getCtx();
    const { orgID } = ctx.user;
    try {
      // @ts-expect-error TS2345
      const esQuery = ElasticClient.generateGetRuleItemsQuery(orgID, ruleID, offsetParam);

      const indexName = this.getRuleItemsIndexName();
      const searchParams: RequestParams.Search = {
        rest_total_hits_as_int: true,
        index: indexName,
        size: innerLimit,
        body: esQuery.rawQuery,
        _source_excludes: excludedProperties || undefined,
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for rule items";
        ctx.logger.error(msg, { error: err });
        throw new Error(msg);
      });

      const {
        body: { took, ...rest },
      } = results;
      let { hits } = rest.hits;
      const { total } = rest.hits;
      let formattedResults = [];
      const haveOffsetInQuery = _.get(esQuery, "rawQuery.search_after", false);
      // @ts-expect-error TS2322
      let offset: string = null;
      // @ts-expect-error TS2322
      let backOffset: string = null;
      if (esQuery.isReversed) {
        hits = hits.reverse();
      }
      if (_.isArray(hits)) {
        // @ts-expect-error TS2322
        formattedResults = hits.map(({ _source }) => _source) ?? [];
      }
      ctx.logger.verbose(`Was found ${formattedResults.length} items`);
      // only drop the extra request for offset if the result is more than one
      if (_.isEmpty(formattedResults)) {
        return {
          items: [],
          totalCount: total,
          // @ts-expect-error TS2322
          offset: null,
          // @ts-expect-error TS2322
          backOffset: null,
        };
      }
      if (formattedResults.length === innerLimit) {
        // We have our requested size + 1, it's not a last page
        ctx.logger.verbose("More items are available");
        if (esQuery.isReversed) {
          // @ts-expect-error TS2345
          offset = ElasticClient.encodeOffset(formattedResults.at(-1));

          if (haveOffsetInQuery) {
            // @ts-expect-error TS2345
            backOffset = ElasticClient.encodeOffset(formattedResults[1]);
          }
          formattedResults = _.drop(formattedResults);
        } else {
          // @ts-expect-error TS2345
          offset = ElasticClient.encodeOffset(formattedResults.at(-2));

          if (_.isEmpty(haveOffsetInQuery) === false) {
            // @ts-expect-error TS2345
            backOffset = ElasticClient.encodeOffset(formattedResults[0]);
          }
          formattedResults = _.dropRight(formattedResults);
        }
      } else if (formattedResults.length > 0) {
        ctx.logger.verbose("Last page reached");
        if (esQuery.isReversed) {
          // @ts-expect-error TS2345
          offset = ElasticClient.encodeOffset(formattedResults.at(-1));
        } else {
          if (haveOffsetInQuery) {
            // @ts-expect-error TS2345
            backOffset = ElasticClient.encodeOffset(formattedResults[0]);
          }
        }
      }
      // @ts-expect-error TS2339
      formattedResults.forEach((item) => delete item.sortableValue);
      ctx.logger.verbose(`The next offset is ${offset}`);
      return {
        items: formattedResults,
        totalCount: total,
        offset,
        backOffset,
      };
    } catch (err) {
      const msg = "Failed getting rule items";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async getRuleItemByID(ruleID: string, itemID: string): Promise<IRuleListItem> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const bdbQuery = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID)
        .andFilter("term", "ID", itemID)
        .build();

      const searchParams: RequestParams.Search = {
        index: indexName,
        body: bdbQuery,
        _source_excludes: ["hashes", "sortableValue", "orgID", "ruleID"],
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for rule items";
        ctx.logger.error(msg, { error: err });
        throw new Error(msg);
      });

      if (results) {
        const {
          body: { hits },
        } = results;
        ctx.logger.verbose("ES list of rule items response:", _.omit(results, "meta"));

        if (_.isArray(hits.hits)) {
          return hits.hits[0]?._source;
        }
      }
      // @ts-expect-error TS2322
      return null;
    } catch (err) {
      const msg = "Failed getting rule items";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async createRuleItem(ruleID: string, ruleItem: IESRuleListItem): Promise<IESRuleListItem> {
    const indexName = this.getRuleItemsIndexName();

    const body: any[] = [{ index: { _index: indexName, _id: ruleItem.ID } }, ruleItem];

    // post to elastic cluster
    this.getCtx().logger.verbose(
      `Indexing rule items. RuleID: ${ruleID}, itemID: ${ruleItem.ID} into elasticSearch`,
    );

    await this.BulkWrite({ refresh: "wait_for", body });
    return ruleItem;
  }

  public async hardDeleteRuleItems(ruleID: string): Promise<void> {
    const indexName = this.getRuleItemsIndexName();
    const checkIndex = await this.CheckIndex(indexName);
    if (checkIndex.body) await this.deleteRuleItems(ruleID);
  }

  public async fillInRuleColumn(
    ruleID: string,
    ruleItems: IESRuleListItem[],
    refresh: boolean | "wait_for" = "wait_for",
  ): Promise<IESRuleListItem[]> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();
      const body: any[] = _.flatMap(ruleItems, (ruleItem) => [
        {
          index: {
            _index: indexName,
            _id: ruleItem.ID,
          },
        },
        ruleItem,
      ]);
      // post to elastic cluster
      ctx.logger.verbose(`Fill in rule items for rule ${ruleID}`);
      ctx.logger.verbose(`Fill in rule items for rule ${ruleID}, ruleItems:`, ruleItems);
      await this.BulkWrite({ refresh, body });
      return ruleItems;
    } catch (err) {
      const msg = "Failed create rule items in ES";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async updateRuleItems(
    ruleID: string,
    ruleItems: IESRuleListItem[],
    refresh = false,
  ): Promise<IESRuleListItem[]> {
    const ctx = this.getCtx();
    try {
      const config: IElasticConfig = await this.getConfig();
      const client: Client = await this.getClient(config);
      const indexName = this.getRuleItemsIndexName();
      const body: any[] = _.flatMap(ruleItems, (ruleItem) => [
        {
          update: {
            _index: indexName,
            _id: ruleItem.ID,
          },
        },
        { doc: ruleItem },
      ]);
      // post to elastic cluster
      ctx.logger.verbose(`Updating ${ruleItems.length} rule items. RuleID: ${ruleID}`);
      await client.bulk({ index: config.indexName, refresh, body });
      ctx.logger.verbose("ES: Updated rule items");
      return ruleItems;
    } catch (err) {
      const msg = "Failed update rule items in ES";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async handleRefreshMappingRules(): Promise<void> {
    const indexName = this.getRuleItemsIndexName();
    await this.handleRefresh(indexName);
  }

  public async findInvalidRuleItems(ruleID: string): Promise<IInvalidRuleItems> {
    const ctx = this.getCtx();
    try {
      const config: IElasticConfig = await this.getConfig();
      const client = await this.getClient(config);
      const indexName = this.getRuleItemsIndexName();

      const duplicatesQueryBuilder = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID).size(0); // don't return items for buckets
      // group by count of duplicated hashes of rule items
      duplicatesQueryBuilder.aggregation(
        "terms",
        "hashes",
        {
          min_doc_count: 2,
          size: 10000,
        },
        "duplicatedRuleItems",
      );
      const duplicatesQuery = duplicatesQueryBuilder.build();

      const invalidItemsQueryBuilder = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID)
        .notFilter("exists", "field", "set")
        .size(10000)
        .rawOption("_source", false);
      const invalidRuleItemsQuery = invalidItemsQueryBuilder.build();

      const searchParams: RequestParams.Msearch = {
        // index: indexName,
        body: [{ index: indexName }, duplicatesQuery, { index: indexName }, invalidRuleItemsQuery],
      };

      // get duplicated rule items by hashes
      const results = await client.msearch(searchParams);

      let duplicatedItemHashes: string[] = [];
      let invalidItemIDs: string[] = [];

      if (results) {
        const {
          body: { responses },
        } = results;
        ctx.logger.verbose("ES invalid rule items response:", _.omit(results, "meta"));

        const [duplicatesResponse, invalidItemsResponse] = responses;

        // get duplicated items from response
        if (duplicatesResponse?.aggregations?.duplicatedRuleItems) {
          const { buckets } = duplicatesResponse?.aggregations.duplicatedRuleItems || {
            buckets: null,
          };
          if (_.isArray(buckets) && !_.isEmpty(buckets)) {
            // take hashes of duplicated rule items from aggregation results
            duplicatedItemHashes = _.map(buckets, ({ key }) => key);
          }
        }

        // get invalid items from response
        if (invalidItemsResponse?.hits?.hits && !_.isEmpty(invalidItemsResponse?.hits?.hits)) {
          invalidItemIDs = _.map(invalidItemsResponse?.hits?.hits, ({ _id }) => _id);
        }
      }

      return { duplicatedItemHashes, invalidItemIDs };
    } catch (err) {
      const msg = "Failed to get rule item duplicates";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async clearRuleItemValidationErrors(ruleID: string): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const query = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID)
        .andFilter("exists", "field", "validationErrors")
        .build();

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.validationErrors = [];",
        },
        ...query,
      };

      ctx.logger.verbose(`ES: Clearing validation errors for all rule items of ${ruleID} rule.`);

      await this.UpdateItemsByQuery(indexName, body);
    } catch {
      ctx.logger.warn(`Failed to clear validation errors for all rule items of ${ruleID} rule.`);
    }
  }

  public async markDuplicatedRuleItems(ruleID: string, duplicateHashes: string[]): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const query = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID)
        .andFilter("terms", "hashes", duplicateHashes)
        .build();

      const body = {
        script: {
          lang: "painless",
          source:
            "if (ctx._source.validationErrors == null) {" +
            'ctx._source.validationErrors = ["duplicated"]' +
            '} else {ctx._source.validationErrors.add("duplicated");}',
        },
        ...query,
      };

      ctx.logger.verbose(`ES: Marking some rule items of ${ruleID} rule as duplicate.`);

      await this.UpdateItemsByQuery(indexName, body);
    } catch {
      ctx.logger.warn(`Failed to mark rule items of ${ruleID} rule as duplicate.`);
    }
  }

  public async markInvalidRuleItems(ruleID: string, invalidItemIDs: string[]): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const query = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID)
        .andFilter("terms", "ID", invalidItemIDs)
        .build();

      const body = {
        script: {
          lang: "painless",
          source:
            "if (ctx._source.validationErrors == null) {" +
            'ctx._source.validationErrors = ["invalid"]' +
            '} else {ctx._source.validationErrors.add("invalid");}',
        },
        ...query,
      };

      ctx.logger.verbose(`ES: Marking some rule items of ${ruleID} rule as invalid.`);

      await this.UpdateItemsByQuery(indexName, body);
    } catch {
      ctx.logger.warn(`Failed to mark rule items of ${ruleID} rule as invalid.`);
    }
  }

  private getRuleItemsIndexName(): string {
    const ctx = this.getCtx();
    if (_.isEmpty(ctx.env)) {
      throw new Error("Env is required parameter to get IndexName");
    }
    return `multisetelastic_${ctx.env}_v2`;
  }

  public async updateRuleItemByID(
    ruleID: string,
    itemID: string,
    ruleItem: IESRuleListItem,
  ): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const queryBuilder = BDB().rawOption("script", {
        lang: "painless",
        source: "ctx._source = params.ruleItem;",
        params: {
          ruleItem,
        },
      });

      ctx.logger.verbose(`ES: Updating item ${itemID} for rule with ruleID:${ruleID}.`);

      const result = await this.UpdateItem(indexName, itemID, queryBuilder.build());
      ctx.logger.verbose(`ES: Updated ${result.body.updated} rule items.`);
    } catch (err) {
      const msg = "Failed updating rule item in ES";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async deleteRuleItemsConditions(
    ruleID: string,
    ruleItemsConditions: string[],
  ): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();
      const query = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID).build();
      const body = {
        script: {
          lang: "painless",
          source:
            "if (ctx._source.conditions != null) {" +
            "for (int j=params.ruleItemsConditions.length-1; j>=0; j--) {" +
            "for (int i=ctx._source.conditions.length-1; i>=0; i--) {" +
            "if (ctx._source.conditions[i].property == params.ruleItemsConditions[j]) {" +
            "				ctx._source.conditions.remove(i);" +
            "}" +
            "}" +
            "}" +
            "}",
          params: {
            ruleItemsConditions,
          },
        },
        ...query,
      };

      ctx.logger.verbose(`ES: Deleting conditions for rule ${ruleID}: `, ruleItemsConditions);

      const result = await this.UpdateItemsByQuery(indexName, body);
      ctx.logger.verbose("ES: Rule conditions deleted successfully: ", result.body);
    } catch (err) {
      const msg = "Failed deleting rule item conditions in ES";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async deleteRuleItems(ruleID: string, itemIDs?: string[]): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();
      const bdbQuery = ElasticClient.getBaseQuery(ctx.user.orgID, ruleID);
      if (itemIDs?.length) {
        bdbQuery.andFilter("terms", "ID", itemIDs);
      }

      await this.DeleteItemsByQuery(indexName, bdbQuery.build());
    } catch (err) {
      const msg = "Failed deleting row for rule items";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  private assembleQueryByExpense({
    orgID,
    ruleID,
    entity,
    action,
  }: {
    action: IAction;
    entity: IExpense;
    orgID: string;
    ruleID: string;
  }): object {
    const valueKeys = action["andSetValuesFrom"];

    const query = ElasticClient.getBaseQuery(orgID, ruleID)
      .andFilter("exists", "field", "set")
      .size(10000);

    // build the 'term' elements for each Key in the andSetValuesFrom query
    for (const key of valueKeys) {
      const value = _.get(entity, key, null);
      query.andFilter("bool", (a) => {
        a.orFilter("bool", (b) =>
          b.notFilter("nested", {
            path: "conditions",
            ...BDB().query("term", "conditions.property", key).build(),
          }),
        ); // Rule items that have this property with matching value
        a.orFilter("nested", {
          path: "conditions",
          ...BDB()
            .query("bool", (b) =>
              (key === "amount"
                ? b.andFilter("term", "conditions.operator", ConditionOperator.EQ)
                : b
              )
                .andFilter("term", "conditions.property", key)
                .andFilter("term", "conditions.value", value ?? "null"),
            )
            .build(),
        });
        // Rule items with "Any Value" for this property match any expense value
        if (key !== "amount") {
          a.orFilter("nested", {
            path: "conditions",
            ...BDB()
              .query("bool", (b) =>
                b
                  .andFilter("term", "conditions.property", key)
                  .andFilter("term", "conditions.value", SpecialValues.AnyValue),
              )
              .build(),
          });
        }
        if (key === "amount" && value !== null) {
          [ConditionOperator.GT, ConditionOperator.LT].forEach((operator) => {
            a.orFilter("nested", {
              path: "conditions",
              ...BDB()
                .query("bool", (b) =>
                  b
                    .andFilter("term", "conditions.operator", operator)
                    .andFilter("term", "conditions.property", key)
                    .andFilter("range", "conditions.value", {
                      [operator === ConditionOperator.GT
                        ? ConditionOperator.LT
                        : ConditionOperator.GT]: value,
                    }),
                )
                .build(),
            });
          });
        }
        return a;
      });
    }

    return query.build();
  }

  public async getRuleItemsByExpense({
    orgID,
    ruleID,
    expense,
    action,
  }: {
    action: IAction;
    expense: IExpense;
    orgID: string;
    ruleID: string;
  }) {
    const ctx = this.getCtx();

    try {
      const indexName = this.getRuleItemsIndexName();
      const query = this.assembleQueryByExpense({ orgID, ruleID, entity: expense, action });
      const searchParams: RequestParams.Search = {
        rest_total_hits_as_int: true,
        index: indexName,
        body: query,
        _source_excludes: ["hashes", "sortableValue", "orgID"],
      };

      ctx.logger.verbose("Search params:", searchParams);
      let response;
      try {
        response = await this.Search(searchParams);
        if (response) {
          ctx.logger.verbose("ES multisetElastic response:", _.omit(response, "meta"));
          const hits = _.get(response, "body.hits.hits", []);
          if (hits.length > 0) {
            return hits.map((hit) => hit._source);
          }
        }
      } catch (e) {
        // @ts-expect-error TS18046
        ctx.logger.error(e.message);
      }
      return [];
    } catch (err) {
      const msg = "Failed search rule items by expense";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async updateSetMappingRuleItems(
    ruleID: string,
    ruleItemIDs: string[],
    set: object,
  ): Promise<void> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();

      const query = {
        bool: {
          must: [
            {
              terms: {
                ID: ruleItemIDs,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.set = params.set",
          params: {
            set,
          },
        },
        query,
      };

      ctx.logger.verbose(`Updating set mapping rule ${ruleID} items `, ruleItemIDs);

      await this.UpdateItemsByQuery(indexName, body);
      ctx.logger.verbose(`Updated set mapping rule ${ruleID} items `, ruleItemIDs);
    } catch (err) {
      const msg = `Failed to update set mapping rule ${ruleID} items in ES`;
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  public async searchListItemsByCondition({
    orgID,
    fieldProperty,
    fieldValue,
    ruleIDs,
  }: {
    fieldProperty: string;
    fieldValue: string;
    orgID: string;
    ruleIDs?: string[];
  }): Promise<IESRuleListItem[]> {
    const ctx = this.getCtx();
    try {
      const indexName = this.getRuleItemsIndexName();
      const query = BDB().query("term", "orgID", orgID);
      if (ruleIDs?.length) {
        query.andQuery("terms", "ruleID", ruleIDs);
      }

      query.andQuery("bool", (b) => {
        b.andFilter("nested", {
          path: "conditions",
          ...BDB().query("term", "conditions.property", fieldProperty).build(),
        }).andFilter("nested", {
          path: "conditions",
          ...BDB().query("term", "conditions.value", fieldValue).build(),
        });

        return b;
      });

      const searchParams: RequestParams.Search = {
        rest_total_hits_as_int: true,
        index: indexName,
        size: 10000,
        body: query.build(),
      };

      ctx.logger.verbose("Search rule items", searchParams);
      let response;
      try {
        response = await this.Search(searchParams);
        if (response) {
          ctx.logger.verbose("ES search result:", _.omit(response, "meta"));
          const hits = _.get(response, "body.hits.hits", []);
          if (hits.length > 0) {
            return hits.map((hit) => hit._source);
          }
        }
      } catch (e) {
        // @ts-expect-error TS18046
        ctx.logger.error(e.message);
      }
      return [];
    } catch (err) {
      const msg = "Failed search rule items";
      ctx.logger.error(msg, { error: err });
      throw new Error(msg);
    }
  }

  // This method is used to import mapping rules. We only use ID for sorting.
  public async searchRuleItemsByHash(ruleID: string, hashes: string[]) {
    const generateQuery = (orgID, ruleId, offset) => {
      const bdbQuery = ElasticClient.getBaseQuery(orgID, ruleId);
      bdbQuery.andFilter("terms", "hashes", hashes);
      if (offset) {
        bdbQuery.rawOption("search_after", offset.split("|"));
      }
      bdbQuery.rawOption("sort", sortSettingByID);
      return bdbQuery.build();
    };
    return await this.getAllItems(ruleID, generateQuery);
  }

  private async getAllItems(ruleID: string, generateGetRuleItemsQuery) {
    const ctx = this.getCtx();
    const indexName = this.getRuleItemsIndexName();

    const searchParams: any = {
      rest_total_hits_as_int: true,
      size: 10000,
      index: indexName,
    };
    return await Utils.retry(
      async () => {
        let ruleItems: unknown[] = [];
        let totalCount = 0;
        let offset = null;
        let count = 0;
        try {
          do {
            searchParams.body = generateGetRuleItemsQuery(ctx.user.orgID, ruleID, offset);
            const response = await this.Search(searchParams);
            const records = _.get(response, "body.hits.hits", []);
            totalCount = response.body.hits.total;
            if (totalCount > 0) {
              // @ts-expect-error TS2322
              offset = encodeURIComponent(records.at(-1)._source.ID);
              const sources = records.map((item) => item._source);
              ruleItems = [...ruleItems, ...sources];
              count += sources.length;
            }
          } while (count !== totalCount);
          return ruleItems;
        } catch (err) {
          const msg = "Failed search rule items";
          ctx.logger.error(msg, { error: err });
          throw new Error(msg);
        }
      },
      () => true,
      1,
    );
  }

  public async getApprovalRulesForExecution({
    orgID,
    orgFields,
    expense,
    limit = 10000,
  }: {
    expense: IExpense;
    orgFields: IField[];
    orgID: string;
    limit?: number;
  }): Promise<Record<string, IPolicyRuleRecord[]>> {
    const ctx = this.getCtx();
    try {
      ctx.logger.verbose(`Getting approval rules for execution. orgID: ${orgID}`);

      const query = BDB()
        .size(0)
        .aggregation("terms", "type", { size: limit }, "types", (a) => {
          return a.aggregation(
            "top_hits",
            {
              size: limit,
              sort: { order: SortOrderDirection.asc },
            },
            "top_hits_rules",
          );
        })
        .query("term", "orgID", orgID)
        .query("nested", { path: "evaluation" }, (q) =>
          q
            .orQuery("bool", (topLevelQuery) => {
              this.buildHighOrderApprovalRulesQuery({
                topLevelQuery,
                operator: LogicalOperator.All,
                fields: orgFields,
                expense,
              });

              return topLevelQuery;
            })
            .orQuery("bool", (topLevelQuery) => {
              this.buildHighOrderApprovalRulesQuery({
                topLevelQuery,
                operator: LogicalOperator.Any,
                fields: orgFields,
                expense,
              });

              return topLevelQuery;
            }),
        )
        .notQuery("term", "isDeleted", true)
        .build();

      const searchParams: RequestParams.Search = {
        index: APPROVAL_RULES_INDEX,
        body: query,
      };
      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for approval rules";
        this.getCtx().logger.error(msg, { error: err });
        throw new Error(msg);
      });

      if (results) {
        const {
          body: { hits, aggregations },
        } = results;
        this.getCtx().logger.verbose(
          `${hits.total.value} approval rules received by orgID ${orgID} from ES`,
        );
        this.getCtx().logger.verbose(
          `Approval rules response by orgID ${orgID} from ES:`,
          _.omit(results, "meta"),
        );

        if (aggregations?.types) {
          const { buckets } = aggregations.types;
          if (_.isArray(buckets) && !_.isEmpty(buckets)) {
            return _.reduce(
              buckets,
              (result, bucket) => ({
                ...result,
                [bucket.key]: bucket?.top_hits_rules?.hits?.hits?.map(({ _source }) => _source),
              }),
              {},
            );
          }
        }
      }
      return {};
    } catch (e) {
      const msg = "Failed to get approval rules";
      this.getCtx().logger.error(msg, { error: e });
      // @ts-expect-error TS2769
      throw new Error(e);
    }
  }

  buildHighOrderApprovalRulesQuery({
    topLevelQuery,
    operator,
    fields,
    expense,
  }: {
    expense: IExpense;
    fields: IField[];
    operator: LogicalOperator;
    topLevelQuery;
  }) {
    topLevelQuery
      .addQuery("term", "evaluation.if", operator)
      .addQuery("nested", { path: "evaluation.conditions" }, (q) => {
        if (operator === LogicalOperator.All) {
          q.addQuery("bool", (b) => {
            this.buildApprovalRulesQuery({ topLevelQuery: b, fields, expense });
            return b;
          });
        } else {
          q.orQuery("bool", (b) => {
            this.buildApprovalRulesQuery({
              topLevelQuery: b,
              fields,
              expense,
              isNeedSkipValue: false,
            });
            return b;
          });
        }
        return q;
      });
  }

  buildApprovalRulesQuery({
    topLevelQuery,
    fields,
    expense,
    isNeedSkipValue = true,
  }: {
    expense: IExpense;
    fields: IField[];
    topLevelQuery;
    isNeedSkipValue?: boolean;
  }) {
    // for amount
    const amountValue = _.get(expense, "amount", null);
    this.buildAmountApprovalRulesQuery(topLevelQuery, amountValue);

    // for receipt
    this.buildReceiptApprovalRulesQuery(topLevelQuery);

    fields.forEach((field) => {
      const expenseVal = _.get(expense, field.property, null);

      if (expenseVal) {
        // EQ
        topLevelQuery.query("bool", (b) => {
          this.buildQuery(b, {
            operator: ConditionOperator.EQ,
            property: field.property,
            value: expenseVal,
          });
          isNeedSkipValue &&
            this.buildQuery(b, {
              operator: ConditionOperator.EQ,
              property: field.property,
              mustNot: true,
              skipValue: true,
            });
          return b;
        });

        // NEQ
        topLevelQuery.query("bool", (b) => {
          this.buildQuery(b, {
            operator: ConditionOperator.NEQ,
            property: field.property,
            value: expenseVal,
            mustNot: true,
          });
          isNeedSkipValue &&
            this.buildQuery(b, {
              operator: ConditionOperator.NEQ,
              property: field.property,
              mustNot: true,
              skipValue: true,
            });
          return b;
        });

        // OF
        topLevelQuery.query("bool", (b) => {
          this.buildQuery(b, {
            operator: ConditionOperator.OF,
            property: field.property,
            value: expenseVal,
          });
          isNeedSkipValue &&
            this.buildQuery(b, {
              operator: ConditionOperator.OF,
              property: field.property,
              mustNot: true,
              skipValue: true,
            });
          return b;
        });

        // NOF
        topLevelQuery.query("bool", (b) => {
          this.buildQuery(b, {
            operator: ConditionOperator.NOF,
            property: field.property,
            value: expenseVal,
            mustNot: true,
          });
          isNeedSkipValue &&
            this.buildQuery(b, {
              operator: ConditionOperator.NOF,
              property: field.property,
              mustNot: true,
              skipValue: true,
            });
          return b;
        });
      }
    });
  }

  buildQuery(topLevelQuery, options) {
    const {
      operator,
      property,
      value = null,
      mustNot = false,
      skipValue = false,
      isRange = false,
    } = options;

    if (mustNot) {
      topLevelQuery.orQuery("bool", (q) =>
        q.notQuery("bool", (que) => {
          que
            .query("term", "evaluation.conditions.property", property)
            .query("term", "evaluation.conditions.operator", operator);

          if (isRange) {
            que.query("range", "evaluation.conditions.value", { [operator]: value });
          } else if (!skipValue) {
            que.query("terms", "evaluation.conditions.value", _.isArray(value) ? value : [value]);
          }

          return que;
        }),
      );
    } else {
      topLevelQuery.orQuery("bool", (q) =>
        q.andQuery("bool", (que) => {
          que
            .query("term", "evaluation.conditions.property", property)
            .query("term", "evaluation.conditions.operator", operator);

          if (isRange) {
            que.query("range", "evaluation.conditions.value", { [operator]: value });
          } else if (!skipValue) {
            que.query("terms", "evaluation.conditions.value", _.isArray(value) ? value : [value]);
          }

          return que;
        }),
      );
    }
  }

  buildAmountApprovalRulesQuery(topLevelQuery, value) {
    this.buildApprovalRulesMustQuery({
      topLevelQuery,
      operator: ConditionOperator.EQ,
      property: "amount",
      value,
    });
    [
      ConditionOperator.GTE,
      ConditionOperator.GT,
      ConditionOperator.LTE,
      ConditionOperator.LT,
    ].forEach((operator) => {
      this.buildApprovalRulesMustQuery({ topLevelQuery, operator, property: "amount" });
    });
  }

  buildReceiptApprovalRulesQuery(topLevelQuery) {
    [ConditionOperator.EQ, ConditionOperator.NEQ].forEach((operator) => {
      this.buildApprovalRulesMustQuery({
        topLevelQuery,
        operator,
        property: "receipt",
        value: true,
      });
    });
  }

  buildApprovalRulesMustQuery({
    topLevelQuery,
    operator,
    property,
    value,
  }: {
    operator: string;
    property: string;
    topLevelQuery;
    value?: string | boolean;
  }) {
    topLevelQuery.andQuery("bool", (q) => {
      this.buildQuery(q, { operator, property, skipValue: true, mustNot: true });
      if (value) {
        this.buildQuery(q, { operator, property, value });
      } else {
        this.buildQuery(q, { operator, property, skipValue: true });
      }

      return q;
    });
  }

  static getBaseQuery(orgID: string, ruleID: string) {
    return BDB().filter("term", "orgID", orgID).andFilter("term", "ruleID", ruleID);
  }
}
