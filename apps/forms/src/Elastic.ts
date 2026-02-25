import BDB from "bodybuilder";
import _ from "lodash";

import type { IExpense, IFieldRecord, ISearchListItemParams } from "@core/center-sdk";
import { CIDError, Utils, type IContext } from "@core/common";
import { ElasticClient, type IElasticConfig, type RequestParams } from "@core/elastic";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { standardItemsOrgID } from "./Snapshots";
import type { IFieldEvaluation, IListItem, IListItemChanges, IListItemCount } from "./Types";
import { getConditionForRule } from "./utils";

export const configFileName = "elastic/listitem-to-elastic-config";
export const DEFAULT_SIZE_LIMIT = 100;
export const TOP_HITS_LIMIT = 100;
// TODO: refactor
export const VISIBILITY_RULES_INDEX = "visibility-rules";

export type IESListItemsQuery = {
  isReversed: boolean;
  rawQuery: any;
};

type IExpenseTypeListItem = {
  glCodeID?: string;
  mccs?: string[];
};

type IBusinessPurposeListItem = {
  lastExpenseTimeStamp?: string;
};

export type IBaseListItem = {
  ID: string;
  createdDateTime: string;
  fieldID: string;
  isDeleted: boolean;
  name: string;
  orgID: string;
  category?: string;
  description?: string;
  externalID?: string;
  ruleIDs?: string[];
  updatedDateTime?: string;
};

export type IESListItem = IBaseListItem & IExpenseTypeListItem & IBusinessPurposeListItem;

export type IESFieldsListItemResponse = Map<string, IESFieldListItemsResponse>;

export type IESFieldListItemsResponse = {
  items: IESListItem[];
  // Back offset should not exist on first page or when number of items is less then limit
  backOffset?: string;
  // Offset, can be called forward offset too, should not exist on last page or when number of items is less then limit
  offset?: string;
  totalCount?: number;
};

const sortSetting: any[] = [{ "name.keyword": "asc" }, { ID: "asc" }];

export class ESListItemsQuery {
  static GenerateTextSearchQuery({
    filterValue,
    toQuery,
    searchType,
    getSearchTerm,
  }: {
    filterValue: string;
    getSearchTerm: (string) => object;
    searchType: string;
    toQuery: BDB.QuerySubFilterBuilder;
  }) {
    const hasMutipleValues = filterValue.includes(",");
    if (hasMutipleValues) {
      const values = filterValue.split(",");
      toQuery.filter("bool", (b) => {
        const buildQuery = (q, idx) => {
          if (idx <= values.length - 1) {
            buildQuery(q.orFilter(searchType, getSearchTerm(values[idx])), idx + 1);
          }
          return q;
        };
        return buildQuery(b, 0);
      });
    } else {
      // eslint-disable-next-line unicorn/no-array-method-this-argument
      toQuery.filter(searchType, getSearchTerm(filterValue));
    }
  }

  static GenerateGetListItemsQuery({
    fieldIDs,
    ruleIDs,
    contains,
    limit,
    offset,
    showDeleted,
    showHidden,
    orgID,
    searchType,
    externalIDs,
  }: {
    contains: string;
    fieldIDs: string[];
    limit: number;
    offset: string;
    orgID: string;
    ruleIDs: string[];
    searchType;
    showDeleted: boolean;
    showHidden: boolean;
    externalIDs?: string[];
  }): IESListItemsQuery {
    const bdbQuery = BDB().filter("terms", "orgID", [standardItemsOrgID, orgID]);
    let offsetParam = offset;
    let isReversed = false; // is the offset a previousOffset?
    let sortValues: any[];
    if (offsetParam) {
      const segments = offsetParam.split("|");
      if (segments.length > 2) {
        // 3rd segment contains reversed if this is a "previousOffset"
        sortValues = _.take(segments, 2);

        // @ts-expect-error TS2532
        isReversed = segments.at(-1).toLowerCase() == "reversed";

        // re-assemble without the reversed for the "normal" offset expected in the paginator
        offsetParam = sortValues.join("|");
      }
    }

    sortSetting[0]["name.keyword"] = isReversed ? "desc" : "asc";

    if (_.isArray(fieldIDs)) {
      bdbQuery.filter("terms", "fieldID", fieldIDs);

      if (_.isArray(ruleIDs) || !showHidden) {
        bdbQuery.andFilter("bool", (a) => {
          a.orFilter("bool", (b) => b.notFilter("exists", "field", "ruleIDs"));

          if (_.isArray(ruleIDs)) {
            a.orFilter("terms", "ruleIDs", ruleIDs);
          }

          return a;
        });
      }

      // We need to get list items from other fields only if we are requesting more then one fieldID
      if (fieldIDs.length > 1) {
        bdbQuery.aggregation("terms", "fieldID", { size: fieldIDs.length }, "fieldIDs", (a) => {
          return a.aggregation(
            "top_hits",
            {
              size: limit,
              sort: sortSetting,
            },
            "top_hits_fields",
          );
        });
        // Don't return hits, we only need aggregations
        // https://www.elastic.co/guide/en/elasticsearch/reference/current/search-aggregations.html#return-only-agg-results
        bdbQuery.rawOption("size", 0);
      }
    } else if (_.isArray(ruleIDs)) {
      bdbQuery.filter("terms", "ruleIDs", ruleIDs);
    }

    if (_.isArray(externalIDs)) {
      bdbQuery.filter("terms", "externalID", externalIDs);
    }

    if (offsetParam) {
      bdbQuery.rawOption("search_after", offsetParam.toLowerCase().split("|"));
    }

    if (_.isString(contains) && !_.isEmpty(contains)) {
      if (searchType === "match_phrase") {
        ESListItemsQuery.GenerateTextSearchQuery({
          filterValue: contains,
          toQuery: bdbQuery,
          searchType,
          getSearchTerm: (val) => ({
            "name.spelling": val,
          }),
        });
      } else {
        ESListItemsQuery.GenerateTextSearchQuery({
          filterValue: contains,
          toQuery: bdbQuery,
          searchType,
          getSearchTerm: (val) => ({
            name: { query: val, operator: "and" },
          }),
        });
      }
    }

    bdbQuery.rawOption("sort", sortSetting);

    if (showDeleted === false) {
      bdbQuery.filter("term", "isDeleted", showDeleted);
    }

    return {
      isReversed,
      rawQuery: bdbQuery.build(),
    };
  }

  static GenerateGetListItemByNameQuery({
    ID,
    fieldID,
    showDeleted,
    orgID,
  }: {
    ID: string;
    fieldID: string;
    orgID: string;
    showDeleted: boolean;
  }): IESListItemsQuery {
    const bdbQuery = BDB()
      .filter("term", "orgID", orgID)
      .filter("term", "fieldID", fieldID)
      .filter("term", "name.keyword", ID);

    if (showDeleted === false) {
      bdbQuery.filter("term", "isDeleted", showDeleted);
    }

    return {
      isReversed: false,
      rawQuery: bdbQuery.build(),
    };
  }

  static GenerateGetListItemQuery({
    ID,
    fieldID,
    showDeleted,
    orgID,
  }: {
    ID: string;
    fieldID: string;
    orgID: string;
    showDeleted: boolean;
  }): IESListItemsQuery {
    const bdbQuery = BDB()
      .filter("term", "orgID", orgID)
      .filter("term", "fieldID", fieldID)
      .filter("term", "ID", ID);

    if (showDeleted === false) {
      bdbQuery.filter("term", "isDeleted", showDeleted);
    }

    return {
      isReversed: false,
      rawQuery: bdbQuery.build(),
    };
  }

  static GenerateGetListItemsByIDsQuery(
    IDs: string[],
    showDeleted: boolean,
    orgID: string,
  ): IESListItemsQuery {
    const bdbQuery = BDB()
      .size(IDs.length)
      .filter("terms", "orgID", [orgID, standardItemsOrgID])
      .andFilter("terms", "ID", IDs);

    if (showDeleted === false) {
      bdbQuery.andFilter("term", "isDeleted", showDeleted);
    }

    return {
      isReversed: false,
      rawQuery: bdbQuery.build(),
    };
  }
}

export class CIDElasticClient extends ElasticClient {
  public static getInstance(ctx: IContext): CIDElasticClient {
    // @ts-expect-error TS18048
    const instance = ctx.params.ElasticClient;
    instance.setCtx(ctx);
    return instance;
  }

  constructor() {
    super(configFileName);
  }

  private getBaseVisibilityRuleQuery(
    fieldIDs: string | string[],
    orgID: string,
  ): { bool: { filter: any[] } } {
    const fieldsFilter = Array.isArray(fieldIDs)
      ? { terms: { fieldID: fieldIDs } }
      : { term: { fieldID: fieldIDs } };
    const orgFilter = { terms: { orgID: [orgID, standardItemsOrgID] } };

    const query = {
      bool: {
        filter: [fieldsFilter, orgFilter],
      },
    };

    return query;
  }

  async QueryVisibilityRulesForExpenseForm({
    fieldIDs,
    orgID,
    filteredOrgFields,
    expense,
    limit: limitParam,
  }: {
    expense: IExpense;
    fieldIDs: string[];
    filteredOrgFields: IFieldRecord[];
    limit: number;
    orgID: string;
  }) {
    try {
      let limit = limitParam;
      if (!limit) limit = DEFAULT_SIZE_LIMIT;

      const query = this.getBaseVisibilityRuleQuery(fieldIDs, orgID);

      query.bool.filter.push({
        bool: {
          should: [
            this.buildHighOrderVisibilityRulesQuery(
              LogicalOperator.All,
              filteredOrgFields,
              expense,
            ),
            this.buildHighOrderVisibilityRulesQuery(
              LogicalOperator.Any,
              filteredOrgFields,
              expense,
            ),
          ],
        },
      });

      const body = {
        size: 0,
        query,
        aggs: {
          fieldID: {
            terms: {
              field: "fieldID",
              size: 10000,
            },
            aggs: {
              include_source: {
                top_hits: {
                  size: limit,
                  _source: {
                    include: ["ID", "if", "conditions"],
                  },
                },
              },
            },
          },
        },
      };

      const searchParams: RequestParams.Search = {
        index: VISIBILITY_RULES_INDEX,
        body,
      };
      const results = await this.Search(searchParams, true).catch((err) => {
        const msg = "Error on querying elastic for visibility rules";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        this.getCtx().logger.verbose(
          `${results.body.hits.total.value} visibility rules received by fieldIDs ${JSON.stringify(
            fieldIDs,
          )} from ES.`,
        );
        this.getCtx().logger.verbose(
          `Visibility rules response by fieldIDs ${JSON.stringify(fieldIDs)} from ES:`,
          _.omit(results, "meta"),
        );

        if (results.body.aggregations?.fieldID) {
          const { buckets } = results.body.aggregations.fieldID;
          if (_.isArray(buckets) && !_.isEmpty(buckets)) {
            // group received visibility rules by fieldID
            return _.reduce(
              buckets,
              (result, bucket) => ({
                ...result,
                [bucket.key]: bucket?.include_source?.hits?.hits?.map(({ _source }) => _source),
              }),
              {},
            );
          }
        }
      }

      return {};
    } catch (err) {
      const msg = "Failed to get visibility rules";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async QueryVisibilityRulesByRuleIDs({
    fieldIDs,
    orgID,
    ruleIDs,
  }: {
    fieldIDs: string[];
    orgID: string;
    ruleIDs: string[];
  }) {
    try {
      const query = this.getBaseVisibilityRuleQuery(fieldIDs, orgID);
      query.bool.filter.push(
        ruleIDs.length > 1
          ? {
              terms: {
                ID: ruleIDs,
              },
            }
          : {
              term: {
                ID: ruleIDs[0],
              },
            },
      );

      const body = {
        size: 10000,
        query,
      };

      const searchParams: RequestParams.Search = {
        index: VISIBILITY_RULES_INDEX,
        body,
      };
      const results = await this.Search(searchParams, true).catch((err) => {
        const msg = "Error on querying elastic for visibility rules";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      this.getCtx().logger.verbose(
        `${results.body.hits.total.value} visibility rules received by fieldIDs ${JSON.stringify(
          fieldIDs,
        )} from ES.`,
        { searchParams, results: results.body.hits.hits },
      );

      return (results?.body?.hits?.hits ?? []).map((e) => e._source);
    } catch (err) {
      const msg = "Failed to get visibility rules";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  /**
   * Gets visibility rules for many fields using aggregation
   *
   * Using for getting first N visibility rules for all fields by OrgID
   *
   * Visibility rules are got with top_hits aggregation
   * and amount of them is managed by 'size' param of the agg.
   * It cannot be more than index.max_inner_result_window parameter
   * of ES index used for storing visibility rules.
   * By default it is 100 items
   *
   * @param fieldIDs - IDs of fields that visibility rules will be received for
   * @param orgID - organization ID
   * @param limit - max received visibility rules, @default 100
   * @returns Map of visibility rules grouped by field ID
   */
  async QueryAllVisibilityRulesByFieldIDs(
    fieldIDs: string[],
    orgID: string,
    limit: number,
  ): Promise<Record<string, IFieldEvaluation[]>> {
    try {
      const limitParam = limit || DEFAULT_SIZE_LIMIT;
      this.getCtx().logger.verbose(
        `Getting All Visibility Rules by fieldIDs: ${JSON.stringify(fieldIDs)} and orgID: ${orgID}`,
      );
      const query = this.getBaseVisibilityRuleQuery(fieldIDs, orgID);

      const aggs = {
        byFieldID: {
          terms: {
            field: "fieldID",
            size: 10000,
          },
          aggs: {
            include_source: {
              top_hits: {
                size: limitParam,
                _source: {
                  includes: ["ID", "if", "conditions"],
                },
              },
            },
          },
        },
      };

      const body = {
        size: 0,
        query,
        aggs,
      };

      const searchParams: RequestParams.Search = {
        index: VISIBILITY_RULES_INDEX,
        body,
      };
      const results = await this.Search(searchParams, true).catch((err) => {
        const msg = "Error on querying elastic for visibility rules";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        this.getCtx().logger.verbose(
          `${results.body.hits.total.value} visibility rules received by fieldIDs ${JSON.stringify(
            fieldIDs,
          )} from ES.`,
        );
        this.getCtx().logger.verbose(
          `Visibility rules response by fieldIDs ${JSON.stringify(fieldIDs)} from ES:`,
          _.omit(results, "meta"),
        );

        if (results.body.aggregations?.byFieldID) {
          const { buckets } = results.body.aggregations.byFieldID;
          if (_.isArray(buckets) && !_.isEmpty(buckets)) {
            // group received visibility rules by fieldID
            return _.reduce(
              buckets,
              (result, bucket) => ({
                ...result,
                [bucket.key]: bucket?.include_source?.hits?.hits?.map(({ _source }) => _source),
              }),
              {},
            );
          }
        }
      }
      return {};
    } catch (err) {
      const msg = "Failed to get visibility rules";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  /**
   * Gets visibility rules for field
   * Returns only first 10000 visibility rules for specified field.
   * TODO: implement pagination in order to get all existing rules for field
   *
   * @param fieldID - ID of field that visibility rules will be received for
   * @param orgID - organization ID
   * @param limit - max received visibility rules, @default 100
   * @returns Array of visibility rules
   */
  async QueryAllVisibilityRulesByFieldID(
    fieldID: string,
    orgID: string,
    limit: number,
  ): Promise<IFieldEvaluation[]> {
    try {
      this.getCtx().logger.verbose(
        `Getting All Visibility Rules by fieldID: ${fieldID} and orgID: ${orgID}`,
      );
      const limitParam = limit || DEFAULT_SIZE_LIMIT;

      const query = this.getBaseVisibilityRuleQuery(fieldID, orgID);

      const body = {
        size: limitParam,
        query,
        _source: {
          includes: ["ID", "if", "conditions"],
        },
      };

      const searchParams: RequestParams.Search = {
        index: VISIBILITY_RULES_INDEX,
        body,
        scroll: "1m", // Scroll time window
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying Elasticsearch for visibility rules";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        let { hits } = results.body.hits;
        const allResults: IFieldEvaluation[] = hits.map(({ _source }) => _source);

        const scrollParams: RequestParams.Scroll = {
          scroll: "1m", // Scroll time window
          scroll_id: results.body._scroll_id,
        };

        while (hits.length > 0) {
          const nextResults = await this.Scroll(scrollParams).catch((err) => {
            const msg = "Error on scrolling Elasticsearch for visibility rules";
            const error = new CIDError(msg, { cause: err });
            this.getCtx().logger.error(msg, { error });
            throw error;
          });

          const { hits: nextHits } = nextResults.body.hits;
          hits = nextHits;

          allResults.push(...hits.map(({ _source }) => _source));

          scrollParams.scroll_id = nextResults.body._scroll_id;
        }

        this.getCtx().logger.verbose(
          `${allResults.length} visibility rules received by fieldID ${fieldID} from ES.`,
        );
        this.getCtx().logger.verbose(
          `Visibility rules response by fieldID ${fieldID} from ES:`,
          allResults,
        );

        return allResults;
      }

      return [];
    } catch (err) {
      const msg = "Failed to get visibility rules";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async QueryListItemsByFieldID({
    fieldID,
    limit = DEFAULT_SIZE_LIMIT,
    offset,
    contains,
    showdeleted,
    showHidden,
    orgID,
    ruleIDs,
    externalIDs,
  }: {
    contains: string;
    fieldID: string;
    offset: string;
    orgID: string;
    ruleIDs: string[];
    showHidden: boolean;
    showdeleted: boolean;
    externalIDs?: string[];
    limit?: number;
  }) {
    // We do this to know that we are on the last page
    let limitParam = limit || DEFAULT_SIZE_LIMIT;
    limitParam += 1;

    const response = await this.QueryListItems({
      fieldIDs: [fieldID],
      ruleIDs,
      externalIDs,
      contains,
      limit: limitParam,
      offset,
      showDeleted: showdeleted,
      showHidden,
      orgID,
      searchType: "match_phrase",
    });

    this.getCtx().logger.verbose(`Got list items for a field ID: ${fieldID} from ES`);

    return response;
  }

  async QueryListItemsByFieldIDs({
    fieldIDs,
    limit,
    offset,
    contains,
    showDeleted,
    showHidden,
    orgID,
  }: {
    contains: string;
    fieldIDs: string[];
    limit: number;
    offset: string;
    orgID: string;
    showDeleted: boolean;
    showHidden: boolean;
  }) {
    const response = await this.QueryListItems({
      fieldIDs,
      // @ts-expect-error TS2345
      ruleIDs: null,
      contains,
      limit,
      offset,
      showDeleted,
      showHidden,
      orgID,
    });

    this.getCtx().logger.verbose("Got list items for a fields by field IDs from ES");

    return response;
  }

  async QueryListItemsByRuleIDs({
    fieldIDs,
    ruleIDs,
    limit,
    offset,
    contains,
    orgID,
  }: {
    contains: string;
    fieldIDs: string[];
    limit: number;
    offset: string;
    orgID: string;
    ruleIDs: string[];
  }) {
    const response = await this.QueryListItems({
      fieldIDs,
      ruleIDs,
      contains,
      limit,
      offset,
      showDeleted: false,
      showHidden: false,
      orgID,
      searchType: "match_phrase",
    });
    this.getCtx().logger.verbose("Got list items for fields by ruleIDs from ES");

    return response;
  }

  async AddRuleToListItems({
    orgID,
    fieldID,
    listItemIDs,
    ruleID,
  }: {
    fieldID: string;
    listItemIDs: string[];
    orgID: string;
    ruleID: string;
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();

      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItemIDs,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.ruleIDs.add(params.ruleID);",
          params: {
            ruleID,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Updating field ${fieldID} list items with ruleID:${ruleID}`,
      );
      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body);
      this.getCtx().logger.verbose(`ES: Updated ${updateResponse.updated} field list items`);
    } catch (err) {
      this.getCtx().logger.error("Failed to update field list items");
      throw err;
    }
  }

  async ReplaceRuleOfListItemsWith({
    orgID,
    fieldID,
    listItems,
    prevRuleID,
    newRuleID,
  }: {
    fieldID: string;
    listItems: string[];
    newRuleID: string;
    orgID: string;
    prevRuleID: string;
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItems,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source:
            "int indexToReplace = ctx._source.ruleIDs.indexOf(params.prevRuleID); if (indexToReplace > -1) ctx._source.ruleIDs.set(indexToReplace, params.newRuleID);",
          params: {
            prevRuleID,
            newRuleID,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Replacing ruleID ${prevRuleID} in the field ${fieldID} list items with ruleID: ${newRuleID}`,
      );

      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body);
      this.getCtx().logger.verbose(
        `ES: Replaced rules in ${updateResponse.updated} list items of field ${fieldID}`,
      );
    } catch {
      throw new Error(`Failed to replace rules in the field ${fieldID} list items`);
    }
  }

  async CreateVisibilityRule(orgID: string, fieldID: string, rule: IFieldEvaluation) {
    try {
      this.getCtx().logger.verbose(
        `Indexing visibility rule into elasticSearch. FieldID: ${fieldID}`,
      );

      // add properties required for ES entry
      const ruleToCreate = {
        ...rule,
        conditions: rule.conditions.map((item) => getConditionForRule(item)),
        orgID,
        fieldID,
      };

      this.getCtx().logger.verbose("Indexing the following visibility rule into ES:", ruleToCreate);

      const { body: createdRule } = await this.SaveItem(VISIBILITY_RULES_INDEX, ruleToCreate);

      this.getCtx().logger.verbose("Created visibility rule", { createdRule });

      return createdRule;
    } catch (err) {
      const errorMessage = "Failed to add visibility rule";
      this.getCtx().logger.error(errorMessage, { error: err });

      // @ts-expect-error TS2339
      throw new Error(err?.meta?.body?.error || errorMessage);
    }
  }

  async UpdateVisibilityRule({
    orgID,
    fieldID,
    ruleID,
    rule,
  }: {
    fieldID: string;
    orgID: string;
    rule: IFieldEvaluation;
    ruleID: string;
  }) {
    // add properties required for ES entry
    const ruleUpdates = {
      ...rule,
      conditions: rule.conditions.map((item) => getConditionForRule(item)),
      orgID,
      fieldID,
    };

    const query = {
      bool: {
        must: [
          {
            term: {
              orgID,
            },
          },
          {
            term: {
              fieldID,
            },
          },
          {
            term: {
              ID: ruleID,
            },
          },
        ],
      },
    };

    const body = {
      script: {
        lang: "painless",
        source: "ctx._source = params.rule;",
        params: { rule: ruleUpdates },
      },
      query,
    };

    await this.UpdateItemsByQuery(VISIBILITY_RULES_INDEX, body);
  }

  async DeleteVisibilityRulesByFieldInCondition(orgID: string, property: string) {
    const query = {
      bool: {
        must: [
          {
            term: {
              orgID,
            },
          },
          {
            nested: {
              path: "conditions",
              query: {
                bool: {
                  must: [{ match: { "conditions.property": property } }],
                },
              },
            },
          },
        ],
      },
    };
    const body = { query };

    await this.DeleteItemsByQuery(VISIBILITY_RULES_INDEX, body, true);
  }

  async DeleteVisibilityRules(orgID: string, fieldID: string, ruleIDs: string[]) {
    const query = {
      bool: {
        must: [
          {
            term: {
              orgID,
            },
          },
          {
            term: {
              fieldID,
            },
          },
          {
            terms: {
              ID: ruleIDs,
            },
          },
        ],
      },
    };

    const body = { query };

    await this.DeleteItemsByQuery(VISIBILITY_RULES_INDEX, body, true);
  }

  async ReplaceAllRulesOfListItemsWith({
    orgID,
    fieldID,
    listItems,
    newRuleID,
  }: {
    fieldID: string;
    listItems: string[];
    newRuleID: string;
    orgID: string;
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItems,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.ruleIDs.clear(); ctx._source.ruleIDs.add(params.newRuleID)",
          params: {
            newRuleID,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Replacing ruleIDs in the field ${fieldID} list items with ruleID:${newRuleID}`,
      );

      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body);
      this.getCtx().logger.verbose(
        `ES: Replaced rules in ${updateResponse.updated} list items of field ${fieldID}`,
      );
    } catch (err) {
      this.getCtx().logger.error(`Failed to replace rules in the field ${fieldID} list items`);
      throw err;
    }
  }

  async AddExistingRule({
    orgID,
    fieldID,
    listItems,
    ruleID,
  }: {
    fieldID: string;
    listItems: string[];
    orgID: string;
    ruleID: string;
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItems,
              },
            },
          ],
          must_not: [
            {
              term: {
                ruleIDs: ruleID,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.ruleIDs.add(params.ruleID)",
          params: {
            ruleID,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Adding ruleIDs in the field ${fieldID} list items ${JSON.stringify(
          listItems,
          null,
          4,
        )} with ruleID:${ruleID}`,
      );

      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body);
      this.getCtx().logger.verbose(
        `ES: Added rules in ${updateResponse.updated} list items of field ${fieldID}`,
      );
    } catch (err) {
      const msg = `Failed to add rules in the field ${fieldID} list items`;
      this.getCtx().logger.error(msg, { error: CIDError.exposeErrorProperties(err) });
      throw err;
    }
  }

  async DeleteRulesFromListItems({
    orgID,
    fieldID,
    listItemIDs,
    ruleIDs,
  }: {
    fieldID: string;
    listItemIDs: string[];
    orgID: string;
    ruleIDs: string[];
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ruleIDs,
              },
            },
            {
              terms: {
                ID: listItemIDs,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.ruleIDs.removeAll(params.ruleIDs)",
          params: {
            ruleIDs,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Updating field ${fieldID} list items with ruleIDs:${JSON.stringify(ruleIDs)}`,
      );
      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body, true);
      this.getCtx().logger.verbose(`ES: Updated ${updateResponse.updated} field list items`);
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.status === 409) {
        this.getCtx().logger.warn("Version conflict", { error });
      } else {
        throw new Error("Failed to update field list items");
      }
    }
  }

  async ClearRulesForListItems(orgID: string, fieldID: string, listItemIDs: string[]) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItemIDs,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.ruleIDs.clear()",
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: Deleting all visibility rules from list items ${listItemIDs.join(
          ", ",
        )} from field ${fieldID}`,
      );

      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body, true);
      this.getCtx().logger.verbose(`ES: Updated ${updateResponse.updated} field list items`);
    } catch {
      throw new Error("Failed to update field list items");
    }
  }

  async DeleteAllVisibilityRulesForField(orgID: string, fieldID: string) {
    try {
      const query = {
        bool: {
          must: [
            {
              term: {
                orgID,
              },
            },
            {
              term: {
                fieldID,
              },
            },
          ],
        },
      };

      const body = {
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(`ES: Clear all visibility rules for field ${fieldID}`);

      await this.DeleteItemsByQuery(VISIBILITY_RULES_INDEX, body, true);
    } catch {
      throw new Error(`Failed to delete ${fieldID} field visibility rules`);
    }
  }

  async PostListItems({
    orgID,
    items,
    fieldID,
    refresh = "wait_for",
  }: {
    fieldID: string;
    items: IESListItem[];
    orgID: string;
    refresh?: boolean | "wait_for";
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();

      const body: any[] = _.flatMap(items, (listValue) => {
        return [
          { index: { _index: config.indexName, _id: `${orgID}|${listValue.ID}` } },
          listValue,
        ];
      });

      this.getCtx().logger.verbose(
        `Indexing field list items. FieldID: ${fieldID}, number of items: ${items.length} into elasticSearch`,
      );

      const { body: bulkResponse } = await this.BulkWrite({ refresh, body });
      return bulkResponse;
    } catch (err) {
      const msg = "Failed to add field list items";
      this.getCtx().logger.error(msg, { error: CIDError.exposeErrorProperties(err) });

      // @ts-expect-error TS2339
      throw new Error(err?.meta?.body?.error || "Failed to add field list items");
    }
  }

  async QueryListItemDuplicates({
    fieldID,
    listItems,
    orgID,
    size,
  }: {
    fieldID: string;
    listItems: { ID: string; name: string; externalID?: string }[];
    orgID: string;
    size?: number;
    // @ts-expect-error TS2366
  }): Promise<{ isDeleted: boolean; name: string; externalID?: string }[]> {
    try {
      const config: IElasticConfig = await this.getConfig();

      const queryBuilder = BDB();

      listItems.forEach((listItem) => {
        queryBuilder.orQuery("bool", (itemBuilder) => {
          itemBuilder
            .addQuery("term", "orgID", orgID)
            .andQuery("term", "fieldID", fieldID)
            .andQuery("term", "name.keyword", listItem.name);

          itemBuilder.notQuery("term", "ID", listItem.ID);
          return itemBuilder;
        });

        if (listItem.externalID) {
          queryBuilder.orQuery("bool", (itemBuilder) => {
            itemBuilder
              .addQuery("term", "orgID", orgID)
              .andQuery("term", "fieldID", fieldID)
              .andQuery("term", "externalID", listItem.externalID);

            itemBuilder.notQuery("term", "ID", listItem.ID);
            return itemBuilder;
          });
        }
      });
      queryBuilder.rawOption("_source", { includes: ["name", "externalID", "isDeleted"] });

      const esQuery = queryBuilder.build();
      const searchParams: RequestParams.Search = {
        index: config.indexName,
        body: esQuery,
      };
      if (size) {
        searchParams.size = size;
      }

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for list item duplicates";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        this.getCtx().logger.verbose("ES list item duplicates response:", _.omit(results, "meta"));

        const hits = _.get(results, "body.hits.hits", []);
        if (hits.length) {
          return hits.map((hit) => ({
            name: hit._source.name.toLowerCase(),
            externalID: hit._source.externalID,
            isDeleted: hit._source.isDeleted,
          }));
        }
        return hits;
      }
    } catch (err) {
      const msg = "Failed to get list item duplicates";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async QueryNumberOfRuleUses(
    orgID: string,
    fieldID: string,
    ruleIDs: string[],
    // @ts-expect-error TS2366
  ): Promise<Record<string, number>> {
    try {
      const config: IElasticConfig = await this.getConfig();

      const query = {
        bool: {
          must: [
            {
              term: { fieldID },
            },
            {
              term: { orgID },
            },
          ],
        },
      };

      const aggs = {
        numberOfRuleUses: {
          filters: {
            filters: ruleIDs.reduce((filters, ruleID) => {
              filters[ruleID] = {
                terms: {
                  ruleIDs: [ruleID],
                },
              };
              return filters;
            }, {}),
          },
        },
      };

      const body = {
        size: 0,
        query,
        aggs,
      };

      const searchParams: RequestParams.Search = {
        index: config.indexName,
        body,
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for number of rule uses";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        this.getCtx().logger.verbose(
          "ES list number of rule uses response:",
          _.omit(results, "meta"),
        );
        if (results.body.aggregations?.numberOfRuleUses) {
          const { buckets } = results.body.aggregations.numberOfRuleUses;
          if (_.isObject(buckets) && !_.isEmpty(buckets)) {
            return _.reduce(
              ruleIDs,
              (result, ruleID) => ({ ...result, [ruleID]: buckets[ruleID]["doc_count"] }),
              {},
            );
          }
        }
        return _.reduce(ruleIDs, (result, ruleID) => ({ ...result, [ruleID]: 0 }), {});
      }
    } catch (err) {
      const msg = "Failed to get number of visibility rule uses";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async QueryRuleUsesListItemIDs(
    orgID: string,
    fieldID: string,
    ruleID: string,
  ): Promise<string[]> {
    try {
      const config: IElasticConfig = await this.getConfig();

      const query = {
        bool: {
          must: [
            {
              term: { orgID },
            },
            {
              term: { fieldID },
            },
            {
              terms: {
                ruleIDs: [ruleID],
              },
            },
          ],
        },
      };

      const body = {
        size: 10000,
        query,
        _source: ["ID"],
      };

      const searchParams: RequestParams.Search = {
        index: config.indexName,
        body,
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic fo rule uses";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        this.getCtx().logger.verbose(
          "ES list number of rule uses response:",
          _.omit(results, "meta"),
        );

        if (_.isArray(results.body.hits.hits)) {
          return results.body.hits.hits.map(({ _source }) => _source.ID);
        }
      }
      return [];
    } catch (err) {
      const msg = "Failed to get list items of visibility rule uses";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async UpdateListItems(orgID: string, fieldID: string, listItems: IListItemChanges[]) {
    try {
      const config: IElasticConfig = await this.getConfig();

      const body: any[] = _.flatMap(listItems, (listValueItem) => {
        const updates: Record<string, string | string[] | boolean | undefined> = {
          name: listValueItem.name,
          description: listValueItem.description,
        };
        if (_.has(listValueItem, "glCodeID")) {
          updates.glCodeID = listValueItem.glCodeID;
        }
        if (_.has(listValueItem, "ruleIDs")) {
          updates.ruleIDs = listValueItem.ruleIDs;
        }
        // Temporary solution to update status for expense types.
        // Need to remove when web and mobile use forms service for CRUD operations directly
        // ERP expense types dimension sync now also relies on being able to un-delete items
        if (_.has(listValueItem, "isDeleted")) {
          updates.isDeleted = listValueItem.isDeleted;
        }
        if (_.has(listValueItem, "externalID")) {
          updates.externalID = listValueItem.externalID;
        }
        if (_.has(listValueItem, "category")) {
          updates.category = listValueItem.category;
        }
        if (_.has(listValueItem, "lastExpenseTimeStamp")) {
          updates.lastExpenseTimeStamp = listValueItem.lastExpenseTimeStamp;
        }
        return [
          { update: { _id: `${orgID}|${listValueItem.ID}`, _index: config.indexName } },
          { doc: updates },
        ];
      });

      // bulk update in elastic cluster
      this.getCtx().logger.verbose(`ES: Updating field ${fieldID} list items`);

      const { body: updateResponse } = await this.BulkWrite({ refresh: "wait_for", body });
      this.getCtx().logger.verbose("ES: Updated field list items", updateResponse);
      if (_.isEmpty(updateResponse)) {
        this.getCtx().logger.error(`ES: Nothing has been updated ${fieldID} list items`);
      }
      return updateResponse;
    } catch (err) {
      const msg = "Failed to update field list items";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async UpdateListItemsStatus(fieldID: string, listItemIDs: string[], isDeleted: boolean) {
    try {
      const config: IElasticConfig = await this.getConfig();
      const query = {
        bool: {
          must: [
            {
              term: {
                fieldID,
              },
            },
            {
              terms: {
                ID: listItemIDs,
              },
            },
            {
              term: {
                isDeleted: !isDeleted,
              },
            },
          ],
        },
      };

      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.isDeleted = params.isDeleted",
          params: {
            isDeleted,
          },
        },
        query,
      };

      // post to elastic cluster
      this.getCtx().logger.verbose(
        `ES: ${
          isDeleted ? "Deactivating" : "Reactivating"
        } field ${fieldID} list items with IDs:${listItemIDs.join(", ")}`,
      );

      const { body: updateResponse } = await this.UpdateItemsByQuery(config.indexName, body);
      this.getCtx().logger.verbose(
        `ES: ${isDeleted ? "Deactivated" : "Reactivated"} ${
          updateResponse.updated
        } field list items`,
      );

      return updateResponse;
    } catch {
      throw new Error(`Failed to ${isDeleted ? "deactivate" : "reactivate"} field list items`);
    }
  }

  static getFormattedResults(hits: any[]) {
    const formattedResults = Array.from({ length: hits.length });
    // Removing last item from the response because we are requesting one extra item to check for last page
    // Should be a bit faster then forEach and push
    for (const [i, hit] of hits.entries()) {
      formattedResults[i] = hit._source;

      // @ts-expect-error TS2571
      delete formattedResults[i].orgID;

      // @ts-expect-error TS2571
      delete formattedResults[i].createdDateTime;

      // @ts-expect-error TS2571
      delete formattedResults[i].fieldID;
    }
    return formattedResults;
  }

  async QueryListItems(
    {
      fieldIDs,
      ruleIDs,
      externalIDs,
      contains,
      limit: paramLimit,
      offset,
      showDeleted,
      showHidden,
      orgID,
      searchType = "match_phrase",
    }: {
      contains: string;
      fieldIDs: string[];
      limit: number;
      offset: string;
      orgID: string;
      ruleIDs: string[];
      showDeleted: boolean;
      showHidden: boolean;
      externalIDs?: string[];
      searchType?: string;
    },
    // @ts-expect-error TS2366
  ): Promise<IESFieldsListItemResponse> {
    let limit = paramLimit;
    if (!paramLimit) limit = DEFAULT_SIZE_LIMIT;

    const config: IElasticConfig = await this.getConfig();

    const esQuery = ESListItemsQuery.GenerateGetListItemsQuery({
      fieldIDs,
      ruleIDs,
      contains,
      limit,
      offset,
      showDeleted,
      showHidden,
      orgID,
      searchType,
      externalIDs,
    });

    const searchParams: RequestParams.Search = {
      rest_total_hits_as_int: true,
      size: fieldIDs.length > 1 ? 0 : limit,
      index: config.indexName,
      body: esQuery.rawQuery,
    };

    this.getCtx().logger.verbose(`QueryListItems query for org: ${orgID}`, {
      fieldIDs,
      ruleIDs,
      searchParams,
    });
    const results = await this.Search(searchParams).catch((err) => {
      const msg = "Error on querying elastic for list items";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    });

    if (results) {
      const ctx = this.getCtx();
      const {
        body: {
          aggregations,
          hits: { hits: paramHits, total: paramTotal },
        },
      } = results;
      ctx.logger.verbose("ES list items response:", _.omit(results, "meta"));

      let hits = [];
      const response: IESFieldsListItemResponse = new Map<string, IESFieldListItemsResponse>();

      if (fieldIDs.length > 1) {
        const fields = aggregations.fieldIDs.buckets;
        fields.forEach((field) => {
          const listItems = CIDElasticClient.getFormattedResults(field.top_hits_fields.hits.hits);
          response.set(field.key, {
            // @ts-expect-error TS2322
            items: listItems,
            totalCount: field.doc_count,

            // @ts-expect-error TS2345
            offset: this.getSearchAfterOffset(listItems),
          });
        });
      } else {
        const haveOffsetInQuery = _.get(esQuery, "rawQuery.search_after", false);

        // @ts-expect-error TS2322
        let offsetParam: string = null;

        // @ts-expect-error TS2322
        let backOffset: string = null;
        hits = paramHits;
        if (esQuery.isReversed) {
          hits = hits.reverse();
        }
        let formattedResults = CIDElasticClient.getFormattedResults(hits);
        ctx.logger.verbose(`Was found ${formattedResults.length} items`);
        // only drop the extra request for offset if the result is more than one
        if (formattedResults.length > 1 && formattedResults.length === limit) {
          // We have our requested size + 1, it's not a last page
          ctx.logger.verbose("More items are available");
          if (esQuery.isReversed) {
            // @ts-expect-error TS2345
            offsetParam = this.encodeOffset(formattedResults.at(-1));

            if (haveOffsetInQuery) {
              // @ts-expect-error TS2345
              backOffset = this.encodeOffset(formattedResults[1]);
            }
            formattedResults = _.drop(formattedResults);
          } else {
            // @ts-expect-error TS2345
            offsetParam = this.encodeOffset(formattedResults.at(-2));

            if (_.isEmpty(haveOffsetInQuery) === false) {
              // @ts-expect-error TS2345
              backOffset = this.encodeOffset(formattedResults[0]);
            }
            formattedResults = _.dropRight(formattedResults);
          }
        } else if (formattedResults.length > 0) {
          ctx.logger.verbose("Last page reached");
          if (esQuery.isReversed) {
            // @ts-expect-error TS2345
            offsetParam = this.encodeOffset(formattedResults.at(-1));
          } else {
            if (haveOffsetInQuery) {
              // @ts-expect-error TS2345
              backOffset = this.encodeOffset(formattedResults[0]);
            }
          }
        }

        if (_.isEmpty(formattedResults)) {
          // @ts-expect-error TS2345
          response.set(fieldIDs[0], {
            items: [],
            totalCount: paramTotal,
            offset: null,
            backOffset: null,
          });
        } else {
          // @ts-expect-error TS2345
          response.set(fieldIDs[0], {
            items: formattedResults,
            totalCount: paramTotal,
            offset: offsetParam,
            backOffset,
          });
        }
      }

      return response;
    }
  }

  async getListItemsCount(orgID: string, fieldID: string): Promise<IListItemCount> {
    const config: IElasticConfig = await this.getConfig();

    const totalCountFilter = BDB()
      .filter("term", "fieldID", fieldID)
      .filter("term", "orgID", orgID);

    const deactivatedCountFilter = BDB()
      .filter("term", "fieldID", fieldID)
      .filter("term", "orgID", orgID)
      .filter("term", "isDeleted", true);

    const bdbQuery = BDB()
      .size(0)
      .aggregation(
        "filters",
        {
          filters: {
            totalCount: totalCountFilter.getFilter(),
            deactivatedCount: deactivatedCountFilter.getFilter(),
          },
        },
        "count",
      )
      .build();

    const searchParams: RequestParams.Search = {
      rest_total_hits_as_int: true,
      size: 0,
      index: config.indexName,
      body: bdbQuery,
    };

    const results = await this.Search(searchParams).catch((err) => {
      const msg = "Error on querying elastic for get items count";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    });

    return {
      totalCount: results.body.aggregations.count.buckets.totalCount.doc_count || 0,
      deactivateItemsCount: results.body.aggregations.count.buckets.deactivatedCount.doc_count || 0,
    };
  }

  async QueryListItem({
    ID,
    fieldID,
    showDeleted,
    orgID,
  }: {
    ID: string;
    fieldID: string;
    orgID: string;
    showDeleted: boolean;
  }): Promise<IESListItem | undefined> {
    const config: IElasticConfig = await this.getConfig();
    const ctx = this.getCtx();

    const idQuery = ESListItemsQuery.GenerateGetListItemQuery({ ID, fieldID, showDeleted, orgID });

    const idSearchParams: RequestParams.Search = {
      from: 0,
      size: 1,
      index: config.indexName,
      body: idQuery.rawQuery,
    };

    const idResults = await this.Search(idSearchParams).catch((err) => {
      const msg = "Error querying Elastic for list item by ID";
      ctx.logger.error(msg, { error: err });
      return undefined;
    });

    const idHits = idResults?.body?.hits?.hits || [];

    ctx.logger.verbose("ES list item request (by ID):", { rawQuery: idQuery.rawQuery });
    ctx.logger.verbose("ES list item response (by ID):", { idResults: _.omit(idResults, "meta") });

    if (idHits.length > 0) {
      const [{ _source }] = idHits;
      const {
        createdDateTime: _createdDateTime,
        orgID: _orgID,
        fieldID: _fieldID,
        ...rest
      } = _source;
      return rest;
    }

    const nameQuery = ESListItemsQuery.GenerateGetListItemByNameQuery({
      ID,
      fieldID,
      showDeleted,
      orgID,
    });

    const nameSearchParams: RequestParams.Search = {
      from: 0,
      size: 1,
      index: config.indexName,
      body: nameQuery.rawQuery,
    };

    const nameResults = await this.Search(nameSearchParams).catch((err) => {
      const msg = "Error querying Elastic for list item by name";
      ctx.logger.error(msg, { error: err });
      return undefined;
    });

    const nameHits = nameResults?.body?.hits?.hits || [];

    ctx.logger.verbose("ES list item request (by name):", { rawQuery: nameQuery.rawQuery });
    ctx.logger.verbose("ES list item response (by name):", {
      nameResults: _.omit(nameResults, "meta"),
    });

    if (nameHits.length > 0) {
      const [{ _source }] = nameHits;
      const {
        orgID: _orgID,
        fieldID: _fieldID,
        createdDateTime: _createdDateTime,
        ...rest
      } = _source;

      ctx.logger.warn("Falling back to list item found by name.keyword", { requestedID: ID });
      return rest;
    }

    ctx.logger.warn("No matching list item found by ID or name", { ID, fieldID, orgID });
    return undefined;
  }

  async QueryListItemsByIDs(
    {
      IDs,
      showDeleted,
      orgID,
      formatResult,
    }: {
      IDs: string[];
      orgID: string;
      showDeleted: boolean;
      formatResult?: boolean;
    },

    // @ts-expect-error TS2366
  ): Promise<IESListItem[]> {
    const config: IElasticConfig = await this.getConfig();
    const esQuery = ESListItemsQuery.GenerateGetListItemsByIDsQuery(IDs, showDeleted, orgID);

    const searchParams: RequestParams.Search = {
      from: 0,
      size: 10000,
      index: config.indexName,
      body: esQuery.rawQuery,
    };

    const results = await this.Search(searchParams).catch((err) => {
      const msg = "Error on querying elastic for list items by itemIDs";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    });

    if (results) {
      const ctx = this.getCtx();

      const {
        body: {
          hits: { hits },
        },
      } = results;
      ctx.logger.verbose("ES list items request:", esQuery.rawQuery);

      ctx.logger.verbose("ES list item response:", _.omit(results, "meta"));

      const formattedResults = hits.map(({ _source }) => _source);

      if (_.isEmpty(formattedResults)) {
        ctx.logger.warn("List items with the following IDs not found: ", { IDs });
      } else {
        ctx.logger.verbose(`ES list items result (${formattedResults.length} items)`);
      }
      if (formatResult) {
        return formattedResults.map((item) => ({
          ID: item.ID,
          name: item.name,
        }));
      }
      return formattedResults;
    }
  }

  getSearchAfterOffset(listItems: IListItem[]) {
    // @ts-expect-error TS2322
    const lastItem: IListItem = listItems.at(-1);

    return this.encodeOffset(lastItem);
  }

  encodeOffset(listItem: IListItem): string {
    const encodedName = encodeURIComponent(listItem.name);
    const encodedID = encodeURIComponent(listItem.ID);
    return `${encodedName}|${encodedID}`;
  }

  async DeleteAllItemsForField(fieldID: string, orgID: string) {
    const config: IElasticConfig = await this.getConfig();

    const query = {
      query: {
        bool: {
          must: [
            {
              term: {
                fieldID,
              },
            },
            {
              term: {
                orgID,
              },
            },
          ],
        },
      },
    };

    await this.DeleteItemsByQuery(config.indexName, query);
  }

  async DeleteItemById(fieldID: string, itemID: string, orgID: string) {
    const config: IElasticConfig = await this.getConfig();

    const query = {
      query: {
        bool: {
          must: [
            {
              term: {
                fieldID,
              },
            },
            {
              term: {
                ID: itemID,
              },
            },
            {
              term: {
                orgID,
              },
            },
          ],
        },
      },
    };

    await this.DeleteItemsByQuery(config.indexName, query);
  }

  // Following methods are used for testing only
  async DeleteAllItemsIn(orgID: string) {
    const config: IElasticConfig = await this.getConfig();

    const query = {
      query: {
        bool: {
          filter: {
            term: {
              orgID,
            },
          },
        },
      },
    };

    await this.DeleteItemsByQuery(config.indexName, query);
  }

  async GetListItemByName(orgID: string, fieldID: string, name: string) {
    try {
      const config: IElasticConfig = await this.getConfig();

      const bdbQuery = BDB()
        .addQuery("term", "orgID", orgID)
        .andQuery("term", "fieldID", fieldID)
        .andQuery("match", "name", {
          query: name,
          operator: "and",
        })
        .build();

      const searchParams: RequestParams.Search = {
        index: config.indexName,
        body: bdbQuery,
      };

      const results = await this.Search(searchParams).catch((err) => {
        const msg = "Error on querying elastic for list item";
        const error = new CIDError(msg, { cause: err });
        this.getCtx().logger.error(msg, { error });
        throw error;
      });

      if (results) {
        const ctx = this.getCtx();
        const {
          body: {
            hits: { hits },
          },
        } = results;
        ctx.logger.verbose("ES list item request:", { bdbQuery });

        ctx.logger.verbose("ES list item response:", _.omit(results, "meta"));
        const [listItems] = hits.map(
          // eslint-disable-next-line @typescript-eslint/no-shadow
          ({ _source: { orgID, createdDateTime, fieldID, ...rest } }) => rest,
        );
        if (!listItems) {
          ctx.logger.warn(`List items value is undefined or null for field: ${fieldID}`);
        }
        return listItems;
      }
    } catch (err) {
      const msg = "Failed to get list items by name";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  assembleQueryBySearchParams({
    orgID,
    params,
    showDeleted,
    showHiddenUnderRules = false,
    offset = null,
    limit = 10000,
  }: {
    orgID: string;
    params: ISearchListItemParams[];
    showDeleted: boolean;
    limit?: number;
    offset?: string | null;
    showHiddenUnderRules?: boolean;
  }) {
    const bdbQuery = BDB()
      .size(limit)
      .rawOption("sort", sortSetting)
      .query("terms", "orgID", [standardItemsOrgID, orgID]);
    if (offset) {
      bdbQuery.rawOption("search_after", offset.split("|"));
    }
    if (showDeleted === false) {
      bdbQuery.query("term", "isDeleted", showDeleted);
    }

    params.forEach(({ fieldID, listItems, ruleIDs }) => {
      bdbQuery.orFilter("bool", (listItemBuilder) => {
        listItemBuilder.andFilter("term", "fieldID", fieldID);
        if (listItems?.length) {
          listItemBuilder.andFilter("bool", (valueBuilder) => {
            valueBuilder
              .orFilter("terms", "ID", listItems)
              .orFilter("terms", "name.keyword", listItems);
            return valueBuilder;
          });
        }

        if (_.isArray(ruleIDs) || !showHiddenUnderRules) {
          listItemBuilder.andFilter("bool", (a) => {
            a.orFilter("bool", (b) => b.notFilter("exists", "field", "ruleIDs"));

            if (_.isArray(ruleIDs)) {
              a.orFilter("terms", "ruleIDs", ruleIDs);
            }

            return a;
          });
        }

        return listItemBuilder;
      });
    });
    return bdbQuery.build();
  }

  async GetListItemsBySearchParams({
    orgID,
    params,
    showDeleted,
    showHiddenUnderRules = false,
  }: {
    orgID: string;
    params: ISearchListItemParams[];
    showDeleted: boolean;
    showHiddenUnderRules?: boolean;
  }) {
    this.getCtx().logger.verbose(
      `Searching list items by params: ${JSON.stringify(params)} from ES...`,
    );
    const getListItems = async () => {
      let totalCount = 0;
      let offset: string | null = null;
      let listItems: {
        ID: string;
        createdDateTime: string;
        fieldID: string;
        isDeleted: boolean;
        name: string;
        orgID: string;
        ruleIDs: string[];
      }[] = [];
      const config: IElasticConfig = await this.getConfig();
      const searchParams: RequestParams.Search = {
        rest_total_hits_as_int: true,
        index: config.indexName,
        size: 10000,
      };
      do {
        searchParams.body = this.assembleQueryBySearchParams({
          orgID,
          params,
          showDeleted,
          showHiddenUnderRules,
          offset,
        });
        const response = await this.Search(searchParams);
        const records = _.get(response, "body.hits.hits", []);
        totalCount = response.body.hits.total;
        if (records.length > 0) {
          listItems = [...listItems, ...records.map((hit) => hit._source)];

          offset = this.getSearchAfterOffset(listItems);
        }
      } while (listItems.length !== totalCount);
      return listItems;
    };

    try {
      return await Utils.retry(getListItems, CIDElasticClient.isTimeoutError.bind(this), 5);
    } catch (err) {
      const msg = "Failed search list items";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async UpdateListItemsStatusByNames({
    fieldID,
    names,
    queryStatus = false,
    newStatus = true,
    refresh = true,
  }: {
    fieldID: string;
    names: any[];
    newStatus?: boolean;
    queryStatus?: boolean;
    refresh?: boolean;
  }) {
    try {
      const config: IElasticConfig = await this.getConfig();

      const queryBuilder = BDB()
        .rawOption("sort", { "name.keyword": { order: "asc" } })
        .andQuery("term", "orgID", this.getCtx().user.orgID)
        .andQuery("term", "fieldID", fieldID)
        .andQuery("term", "isDeleted", queryStatus)
        .andQuery("terms", "name.keyword", names);
      const esQuery: any = queryBuilder.build();
      const body = {
        script: {
          lang: "painless",
          source: "ctx._source.isDeleted = params.isDeleted",
          params: {
            isDeleted: newStatus,
          },
        },
        query: esQuery.query,
      };
      const { body: updateResponse } = await this.UpdateItemsByQuery(
        config.indexName,
        body,
        refresh,
      );
      this.getCtx().logger.verbose(
        `ES: ${newStatus ? "Deactivated" : "Activate"}  all field list items`,
        { updateResponse: updateResponse.updated },
      );
      return updateResponse;
    } catch {
      throw new Error(`Failed ${newStatus ? "deactivated" : "activate"} list items`);
    }
  }

  buildVisibilityRulesQuery({
    operator,
    property,
    value = null,
    isArray = false,
    mustNot = false,
    skipValue = false,
    isRange = false,
  }) {
    const obj = { bool: {} };

    const nestedMust = mustNot ? "must_not" : "must";
    obj.bool[nestedMust] = [
      {
        bool: {},
      },
    ];

    const mustWrapper = obj.bool[nestedMust][0].bool;

    mustWrapper.must = [
      {
        term: {
          "conditions.property": property,
        },
      },
      {
        term: {
          "conditions.operator": operator,
        },
      },
    ];

    if (isRange) {
      mustWrapper.must.push({
        range: {
          "conditions.value": {
            [operator]: value,
          },
        },
      });
    } else if (!skipValue) {
      const term = isArray ? "terms" : "term";
      mustWrapper.must.push({
        [term]: {
          "conditions.value": value,
        },
      });
    }
    return obj;
  }

  buildAmountVisibilityRulesQuery(amount) {
    return [
      this.buildVisibilityRulesShouldQuery(ConditionOperator.EQ, "amount", amount),
      ...[
        ConditionOperator.GTE,
        ConditionOperator.GT,
        ConditionOperator.LTE,
        ConditionOperator.LT,
      ].map((operator) => this.buildVisibilityRulesShouldQuery(operator, "amount")),
    ];
  }

  buildReceiptVisibilityRulesQuery() {
    return [
      ...[ConditionOperator.EQ, ConditionOperator.NEQ].map((operator) =>
        this.buildVisibilityRulesShouldQuery(operator, "receipt", true),
      ),
      ...[ConditionOperator.EQ, ConditionOperator.NEQ].map((operator) =>
        this.buildVisibilityRulesShouldQuery(operator, "hasReceipts", true),
      ),
      ...[ConditionOperator.EQ, ConditionOperator.NEQ].map((operator) =>
        this.buildVisibilityRulesShouldQuery(
          operator,
          "receiptAffidavit.receiptAffidavitAvailable",
          true,
        ),
      ),
    ];
  }

  buildVisibilityRulesShouldQuery(
    operator: ConditionOperator,
    property: string,
    value?: string | number | boolean,
  ) {
    return {
      bool: {
        should: [
          this.buildVisibilityRulesQuery({ operator, property, skipValue: true, mustNot: true }),

          value
            ? // @ts-expect-error TS2322
              this.buildVisibilityRulesQuery({ operator, property, value })
            : this.buildVisibilityRulesQuery({ operator, property, skipValue: true }),
        ],
      },
    };
  }

  buildHighOrderVisibilityRulesQuery(operator, fields, expense) {
    return {
      bool: {
        must: [
          {
            term: {
              if: operator,
            },
          },
          {
            nested: {
              path: "conditions",
              query: {
                bool: {
                  [operator === LogicalOperator.Any ? "should" : "must"]:
                    this.getVisibilityRulesQuery(fields, expense),
                },
              },
            },
          },
        ],
      },
    };
  }

  getVisibilityRulesQuery(filteredOrgFields, expense) {
    const conditions = [];
    // add amount conditions

    conditions.push(
      // @ts-expect-error TS2345
      ...this.buildAmountVisibilityRulesQuery(_.get(expense, "amount", null)),
      ...this.buildReceiptVisibilityRulesQuery(),
    );

    filteredOrgFields.forEach((item) => {
      const expenseVal = _.get(expense, item.property, null);

      if (expenseVal) {
        const fieldArrayOfConditions = [
          {
            bool: {
              should: [
                // EQ
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.EQ,
                  property: item.property,
                  value: expenseVal,
                }),
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.EQ,
                  property: item.property,
                  mustNot: true,
                  skipValue: true,
                }),
              ],
            },
          },
          {
            bool: {
              should: [
                // NEQ
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.NEQ,
                  property: item.property,
                  value: expenseVal,
                  mustNot: true,
                }),
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.NEQ,
                  property: item.property,
                  mustNot: true,
                  skipValue: true,
                }),
              ],
            },
          },
          {
            bool: {
              should: [
                // OF

                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.OF,
                  property: item.property,
                  // @ts-expect-error TS2322
                  value: [expenseVal],
                  isArray: true,
                }),
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.OF,
                  property: item.property,
                  mustNot: true,
                  skipValue: true,
                }),
              ],
            },
          },
          {
            bool: {
              should: [
                // NOF

                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.NOF,
                  property: item.property,
                  // @ts-expect-error TS2322
                  value: [expenseVal],
                  mustNot: true,
                  isArray: true,
                }),
                this.buildVisibilityRulesQuery({
                  operator: ConditionOperator.NOF,
                  property: item.property,
                  mustNot: true,
                  isArray: false,
                  skipValue: true,
                }),
              ],
            },
          },
        ];

        // @ts-expect-error TS2345
        conditions.push(...fieldArrayOfConditions);
      }
    });

    return conditions;
  }

  getAllListItemNamesByFieldID<B extends boolean>(input: {
    fieldID: string;
    orgID: string;
    returnInRecordType: B;
    filter_path?: string[];
    returnInLowerCase?: boolean;
    showDeleted?: boolean;
  }): Promise<
    B extends true
      ? { activeItems: Record<string, IESListItem>; inactiveItems: Record<string, IESListItem> }
      : { activeItems: string[]; inactiveItems: string[] }
  >;

  async getAllListItemNamesByFieldID({
    orgID,
    fieldID,
    showDeleted,
    returnInLowerCase = false,
    filter_path,
    returnInRecordType = false,
  }: {
    fieldID: string;
    orgID: string;
    filter_path?: string[];
    returnInLowerCase?: boolean;
    returnInRecordType?: boolean;
    showDeleted?: boolean;
  }): Promise<
    | { activeItems: string[]; inactiveItems: string[] }
    | { activeItems: Record<string, IESListItem>; inactiveItems: Record<string, IESListItem> }
  > {
    try {
      const config: IElasticConfig = await this.getConfig();
      let activeItems;
      let inactiveItems;
      if (returnInRecordType) {
        (activeItems as Record<string, IESListItem>) = {};
        (inactiveItems as Record<string, IESListItem>) = {};
      } else {
        (activeItems as string[]) = [];
        (inactiveItems as string[]) = [];
      }
      let pagination = null;
      let isContinue = true;
      do {
        const bdbQuery = BDB()
          .size(10000)
          .filter("term", "fieldID", fieldID)
          .filter("term", "orgID", orgID);
        if (showDeleted === false) {
          bdbQuery.filter("term", "isDeleted", showDeleted);
        }
        bdbQuery.rawOption("sort", [{ "name.keyword": "asc" }, { ID: "asc" }]);

        if (pagination) {
          bdbQuery.rawOption("search_after", pagination);
        }

        const searchParams: RequestParams.Search = {
          index: config.indexName,
          filter_path: [
            ...(filter_path || [
              "took",
              "hits.total.value",
              "hits.hits._source.name",
              "hits.hits._source.description",
              "hits.hits._source.isDeleted",
            ]),
            ...["hits.hits._source.ID", "hits.hits.sort"],
          ],
          body: bdbQuery.build(),
        };

        const results = await this.Search(searchParams).catch((err) => {
          const msg = "Error on querying elastic fo get all field items";
          const error = new CIDError(msg, { cause: err });
          this.getCtx().logger.error(msg, { error });
          throw error;
        });

        this.getCtx().logger.verbose("Search params: ", { searchParams });
        this.getCtx().logger.verbose("Total: ", { totalHits: results.body.hits.total.value });
        if (results) {
          if (_.isArray(results.body.hits.hits)) {
            results.body.hits.hits.forEach(({ _source: item }) => {
              const preparedName: string = returnInLowerCase ? item.name.toLowerCase() : item.name;
              this.getCtx().logger.verbose("Prepared name: ", { preparedName });
              if (item.isDeleted) {
                if (returnInRecordType) {
                  inactiveItems[preparedName] = item;
                } else {
                  inactiveItems.push(preparedName);
                }
              } else {
                if (returnInRecordType) {
                  activeItems[preparedName] = item;
                } else {
                  activeItems.push(preparedName);
                }
              }
            });
            pagination = results.body.hits.hits.pop()?.sort;
            this.getCtx().logger.verbose("Results size and pagination: ", [
              results.body.hits.hits.length,
              pagination,
            ]);
          } else {
            isContinue = false;
          }
        }
      } while (isContinue);
      this.getCtx().logger.verbose(`All field items for ${fieldID} from ES`, {
        inactiveItems: Object.keys(inactiveItems).length,
        activeItems: Object.keys(activeItems).length,
      });
      return { activeItems, inactiveItems };
    } catch (err) {
      const msg = "Error in get All field items";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error;
    }
  }

  async PostVisibilityRules({
    orgID,
    fieldID,
    visibilityRules,
    refresh = "wait_for",
  }: {
    fieldID: string;
    orgID: string;
    refresh: boolean | "wait_for";
    visibilityRules;
  }) {
    try {
      const body: any[] = _.flatMap(visibilityRules, (visibilityRule) => {
        return [
          { index: { _index: VISIBILITY_RULES_INDEX, _id: visibilityRule.ID } },
          { ...visibilityRule, orgID, fieldID },
        ];
      });

      this.getCtx().logger.verbose(
        `Indexing visibility rules. FieldID: ${fieldID}, number of visibility rules: ${visibilityRules.length} into elasticSearch`,
      );

      const { body: bulkResponse } = await this.BulkWrite({ refresh, body });
      return bulkResponse;
    } catch (err) {
      const msg = "Failed to add visibility rules";
      this.getCtx().logger.error(msg, { error: CIDError.exposeErrorProperties(err) });

      // @ts-expect-error TS2339
      throw new Error(err?.meta?.body?.error || msg);
    }
  }

  async QueryRulesUseListItemIDs(
    orgID: string,
    fieldID: string,
    ruleIDs: string[],
  ): Promise<Record<string, string[]>> {
    try {
      const config: IElasticConfig = await this.getConfig();
      let total = 0;

      // @ts-expect-error TS2322
      let offset: string[] = null;
      let listItems: any = [];
      do {
        const query = BDB()
          .addQuery("term", "fieldID", fieldID)
          .addQuery("term", "orgID", orgID)
          .addQuery("terms", "ruleIDs", ruleIDs)
          .rawOption("sort", { ID: { order: "asc" } })
          .rawOption("size", 10000)
          .rawOption("_source", ["ID", "ruleIDs"]);

        if (offset) {
          query.rawOption("search_after", offset);
        }
        const searchParams: RequestParams.Search = {
          index: config.indexName,
          body: query.build(),
        };
        const results = await this.Search(searchParams).catch((err) => {
          const msg = "Error on querying elastic for number of rule uses";
          const error = new CIDError(msg, { cause: err });
          this.getCtx().logger.error(msg, { error });
          throw error;
        });

        if (results) {
          const {
            body: {
              hits: { total: paramTotal, hits },
            },
          } = results;
          this.getCtx().logger.verbose(
            "ES list items of rule uses response:",
            _.omit(results, "meta"),
          );
          total = paramTotal.value;
          offset = hits.at(-1)?.sort;
          listItems = [...listItems, ...hits];
        }
      } while (total !== listItems.length);
      if (listItems.length) {
        const ruleIDMap = listItems.reduce((map, listItem) => {
          const {
            // eslint-disable-next-line @typescript-eslint/no-shadow
            _source: { ruleIDs, ID },
          } = listItem;

          ruleIDs.forEach((ruleID) => {
            if (map.get(ruleID)) {
              map.get(ruleID).push(ID);
            } else {
              map.set(ruleID, [ID]);
            }
          });
          return map;
        }, new Map<string, string[]>());
        return Object.fromEntries(ruleIDMap);
      }
      return _.reduce(ruleIDs, (result, ruleID) => ({ ...result, [ruleID]: [] }), {});
    } catch (err) {
      const msg = "Failed to get list items of visibility rule uses";
      const error = new CIDError(msg, { cause: err });
      this.getCtx().logger.error(msg, { error });
      throw error.cause;
    }
  }

  public static isTimeoutError(error) {
    return error?.name === "TimeoutError" || error?.message === "Request timed out";
  }
}
