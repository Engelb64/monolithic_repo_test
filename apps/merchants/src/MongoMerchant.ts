import _ from "lodash";
import type {
  ClientSession,
  Document,
  Filter,
  FindCursor,
  TransactionOptions,
  UpdateFilter,
  WithTransactionCallback,
} from "mongodb";

import { BookingType, getBookingType, type IMerchant } from "@core/center-sdk";
import { CIDError, Utils, type IContext, type Optional } from "@core/common";
import {
  fromDate,
  fromMongoUUID,
  NoOrgDefaultTransformer,
  toDate,
  toMongoUUID,
  type MongoInstance,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import { merchantCollection } from "./schema";

export const DEFAULT_SIZE_LIMIT = 25;

export type PaginatedMerchant = {
  items: IMerchant[];
  metadata: {
    total: number;
  }[];
};

type IPagedQuery = {
  isReversed?: boolean;
  limit?: number;
  offset?: string;
  sortField?: string;
};

export type IPagedResponse<T> = {
  items: T[];
  // Back offset should not exist on first page or when number of items is less then limit
  backOffset?: string;
  // Offset, can be called forward offset too, should not exist on last page or when number of items is less then limit
  offset?: string;
  totalCount?: number;
};

/** Sort field for database queries and pagination */
export const SORT_FIELD = "name";

export class MerchantTransformer extends NoOrgDefaultTransformer<IMerchant> {
  public static toMongoMergedIDs(IDs: string[]): MongoUUID[] {
    if (_.isEmpty(IDs)) {
      return [];
    }
    return IDs.map(toMongoUUID);
  }

  public static fromMongoMergedIDs(IDs: MongoUUID[]): string[] {
    if (_.isEmpty(IDs)) {
      return [];
    }
    return IDs.map(fromMongoUUID);
  }

  constructor(ctx: IContext) {
    super(ctx, "ID");
  }

  public toMongoDoc(obj: Partial<IMerchant>): Document {
    const etl: Document = {
      ...obj,
      name: obj.name?.trim(),
      mergedIDs: MerchantTransformer.toMongoMergedIDs(obj.mergedIDs ?? []),
      createdDateTime: toDate(obj?.createdDateTime) || new Date(),
      updatedDateTime: new Date(),
    };

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): IMerchant | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    // Apply conversions for specific/nested properties
    etl.mergedIDs = MerchantTransformer.fromMongoMergedIDs(etl.mergedIDs as unknown as MongoUUID[]);
    etl.createdDateTime = fromDate(doc.createdDateTime)!;
    etl.updatedDateTime = fromDate(doc.updatedDateTime)!;

    // Injecting these to maintain backwards compatibility
    etl.merchantCategoryCode = etl.mcc!;
    etl.friendlyName = etl.name;

    return etl as IMerchant;
  }
}

export class MongoMerchant {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<IMerchant>;
  // @ts-expect-error TS2564
  lastResponse: IPagedResponse<IMerchant>;

  constructor(private ctx: IContext) {}

  /**
   * This provides access to the "raw" wrapper instance.
   */
  public async getWrapper(): Promise<MongoWrapper<IMerchant>> {
    if (!this.ctx?.params?.MongoInstance) {
      throw new Error("MongoInstance instance was not initialized on ctx");
    }
    const instance: MongoInstance = this.ctx.params.MongoInstance;
    if (!this.wrapper) {
      this.wrapper = await instance.getWrapper<IMerchant>(
        merchantCollection.name,
        new MerchantTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  public async startSession(): Promise<ClientSession> {
    return await this.wrapper.startSession();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public async withTransaction<T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    const wrapper = await this.getWrapper();
    return await wrapper.withTransaction<T>(fn, options);
  }

  static formatPagedResponse(
    ctx: IContext,
    {
      query,
      totalCount,
      items,
      realQuerySize,
    }: {
      items: IMerchant[];
      query: IPagedQuery;
      realQuerySize: number;
      totalCount: number;
    },
  ): IPagedResponse<IMerchant> {
    let results = items || [];

    if (!results?.length) {
      return {
        items: [],
        totalCount: 0,
        // @ts-expect-error TS2322
        offset: null,
        // @ts-expect-error TS2322
        backOffset: null,
      };
    }

    const haveOffsetInQuery = query.offset || false;
    const { isReversed } = query;
    // @ts-expect-error TS2322
    let offset: string = null;
    // @ts-expect-error TS2322
    let backOffset: string = null;
    let lastItemShift = 1;
    let firstItemShift = 0;

    // We expect results in reversed order when going backwards, reversing them again to make it look like usual results
    if (isReversed) {
      results = results.reverse();
    }

    if (results.length === realQuerySize) {
      if (isReversed) {
        // @ts-expect-error TS2345
        offset = MongoMerchant.buildOffset(results.at(-1));

        if (haveOffsetInQuery) {
          // @ts-expect-error TS2345
          backOffset = MongoMerchant.buildOffset(results[1]);
          firstItemShift = 1;
          lastItemShift = 0;
        }
      } else {
        // @ts-expect-error TS2345
        offset = MongoMerchant.buildOffset(results.at(-2));

        if (haveOffsetInQuery) {
          // @ts-expect-error TS2345
          backOffset = MongoMerchant.buildOffset(results[0]);
        }
      }

      // We have our requested size + 1, it's not a last page
      ctx.logger.verbose("More items are available");
    } else {
      lastItemShift = 0;

      if (results.length !== 0) {
        if (isReversed) {
          // @ts-expect-error TS2345
          offset = MongoMerchant.buildOffset(results.at(-1));
        } else {
          if (haveOffsetInQuery) {
            // @ts-expect-error TS2345
            backOffset = MongoMerchant.buildOffset(results[0]);
          }
        }
      }

      ctx.logger.verbose("No more items are available", {
        count: results.length,
        totalCount: totalCount ?? 0,
      });
    }

    const formattedResults = Array.from({
      length: results.length - lastItemShift - firstItemShift,
    });
    // Removing last item from the response because we are requesting one extra item to check for last page
    // Should be a bit faster then forEach and push
    for (let i = firstItemShift; i < results.length - lastItemShift; i++) {
      formattedResults[i - firstItemShift] = results[i];
    }
    return {
      // @ts-expect-error TS2322
      items: formattedResults,
      totalCount: totalCount ?? 0,
      offset,
      backOffset,
    };
  }

  static buildOffset(merchant: IMerchant): string {
    const sortFieldValue = merchant?.[SORT_FIELD] ?? "";
    return `${sortFieldValue}|${merchant?.ID ?? ""}`;
  }

  static getPagination(offset: string) {
    // take segments without reversed segment if this a 'previousOffset'
    const [sortValue, idValue, direction] = offset.split("|");
    const sortOperator = direction === "reversed" ? "$lt" : "$gt";
    const transformedIdSortValue = toMongoUUID(idValue!);

    return [
      { [SORT_FIELD]: { [sortOperator]: sortValue } },
      {
        [SORT_FIELD]: { ["$eq"]: sortValue },
        ["_id"]: { [sortOperator]: transformedIdSortValue },
      },
    ];
  }

  static isReversedOffset = (offset: string): boolean => {
    if (offset) {
      const segments = offset.toLocaleLowerCase().split("|");
      return segments.includes("reversed");
    }

    return false;
  };

  public async getAllMerchants(onlySearchable = true): Promise<FindCursor<IMerchant>> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = {};
    if (onlySearchable) {
      filter.searchable = true;
    }
    return wrapper.find(filter);
  }

  public async findMerchants({
    offset = "",
    limit = DEFAULT_SIZE_LIMIT,
    mcc,
    prefix = "",
    searchAll = false,
    keywords,
    bookingType,
  }: {
    bookingType?: string;
    keywords?: string[];
    limit?: number;
    mcc?: string;
    offset?: string;
    prefix?: string;
    searchAll?: boolean;
  }): Promise<IPagedResponse<IMerchant>> {
    const wrapper = await this.getWrapper();
    const match: Document = {};

    if (!searchAll) {
      match.searchable = true;
    }

    if (mcc) {
      match.mcc = mcc;
    }

    if (prefix) {
      match.name = { $regex: `^${_.escapeRegExp(prefix)}`, $options: "i" };
    }

    if (keywords?.length) {
      match.$or = [{ name: { $in: keywords } }, { keywords: { $in: keywords } }];
    }

    if (bookingType) {
      match.bookingType = bookingType;
    }

    const params: IPagedQuery = {
      isReversed: MongoMerchant.isReversedOffset(offset),
      offset,
      limit,
    };

    // Negative limit means "all." We use 10000 as an arbitrary limit, though
    // MongoDB also imposes its own 16 MB limit. For positive limits, we query
    // for one extra in order to detect "next page."
    const realQuerySize = limit < 0 ? 10000 : (limit || DEFAULT_SIZE_LIMIT) + 1;

    const paginationQuery = offset ? MongoMerchant.getPagination(offset) : undefined;

    // Split the query up for efficiency
    const totalCount = await wrapper.countDocuments(match, {
      collation: { locale: "en", strength: 1 },
    });

    const filterQuery = [
      { $match: match },
      {
        $match: paginationQuery ? { $or: paginationQuery } : {},
      },
      {
        // Remove fields that the client doesn't need to see, and which can make too-big responses.
        $unset: ["mergedIDs", "notes"],
      },
      {
        $sort: {
          [SORT_FIELD]: 1,
          _id: 1,
        },
      },
      {
        $limit: realQuerySize,
      },
    ];

    const filterResult = (await wrapper.aggregateArrayWithTransform(filterQuery, undefined, {
      collation: { locale: "en", strength: 1 },
    })) as IMerchant[];

    return MongoMerchant.formatPagedResponse(this.ctx, {
      query: params,
      totalCount,
      items: filterResult,
      realQuerySize,
    });
  }

  /**
   * Retrieve one merchant by its name (unique, case insensitive).
   *
   * @param merchantName Name to search for
   * @param searchable Restrict to only-searchable or only not-searchable?
   * @returns IMerchant or null
   */
  public async getMerchantByName(
    merchantName: string,
    searchable?: boolean | null,
  ): Promise<IMerchant | null> {
    const wrapper = await this.getWrapper();
    const name = merchantName?.trim();
    if (_.isEmpty(name)) {
      throw new Error("Merchant name is required for searching merchant");
    }

    const query: Filter<Document> = { name };
    if (!_.isNil(searchable)) {
      query.searchable = searchable;
    }

    // Make sure to add the collation so we use the case-insensitive index
    return await wrapper.findOne(query, { collation: { locale: "en", strength: 1 } });
  }

  /**
   * Retrieve one merchant by its name, falling back to best-match by keywords.
   *
   * BEWARE: This is primarily intended for migrations like MongoDBify where the script is
   * looking for a single best-match merchant. An exception will be thrown if this method
   * can't find a single merchant with searchable=true.
   *
   * @param merchantName Name to search for
   * @returns IMerchant or null
   */
  public async getMerchantByNameOrKeywords(merchantName: string): Promise<IMerchant | null> {
    const name = merchantName?.trim();
    if (_.isEmpty(name)) {
      throw new Error("Merchant name is required for searching merchant");
    }

    // First, search just by name. This avoids any issues that might happen if there happen to be
    // keywords that match an otherwise-unique merchant name.
    const merchant = await this.getMerchantByName(name);
    if (merchant) {
      return merchant;
    }

    // Otherwise, fall back to searching by keywords to find a "best match."
    // Make sure to add the collation so we use the case-insensitive index.
    const wrapper = await this.getWrapper();
    const merchants = await wrapper.findArray(
      { keywords: name },
      {
        sort: { searchable: -1 },
        collation: { locale: "en", strength: 1 },
      },
    );

    if (merchants.length == 0) {
      return null;
    }

    // Either one match, or only the first (sorted) match has searchable=true
    // @ts-expect-error TS2532
    if (merchants.length == 1 || (merchants[0].searchable && !merchants[1]?.searchable)) {
      // @ts-expect-error TS2322
      return merchants[0];
    }

    // Multiple matches with no clear winner. This means the data needs to be cleaned up
    // by hand (or via mbefore the migration script can be run properly.
    throw new CIDError("Multiple merchants found for get-by-keyword", {
      details: { merchantName, foundMerchants: merchants },
    });
  }

  public async getMerchantByID(merchantID: string): Promise<IMerchant | null> {
    const wrapper = await this.getWrapper();
    const id = toMongoUUID(merchantID);
    // MongoDB is pretty smart about this and will actually use both indexes to resolve the query.
    return await wrapper.findOne({ $or: [{ _id: id }, { mergedIDs: id }] });
  }

  public async getMerchantsByMCC(mcc: string, onlySearchable = true): Promise<IMerchant[]> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = { mcc };
    if (onlySearchable) {
      filter.searchable = true;
    }
    return await wrapper.findArray(filter);
  }

  /**
   * Creates a new merchant, unless one with the same name already exists.
   * In that case, returns the existing merchant record for that name.
   */
  public async createMerchantIfMissing(merchant: Optional<IMerchant, "ID">): Promise<IMerchant> {
    try {
      if (!merchant.ID) {
        merchant.ID = Utils.newID();
      }
      this.ctx.logger.verbose(`Creating new merchant ${merchant.name}`, { merchant });

      // Set and/or update bookingType based on the mcc
      const bookingType = getBookingType(merchant.mcc);
      if (bookingType != BookingType.none || !merchant.bookingType) {
        merchant.bookingType = bookingType;
      }

      const wrapper = await this.getWrapper();
      return await wrapper.insert(merchant as IMerchant);
    } catch (err) {
      // CV3-22961 Special handling for a duplicate-key error ... return the merchant matching the name.
      if ((err as Error).message?.startsWith("E11000 ")) {
        this.ctx.logger.verbose(`Merchant ${merchant.name} already exists. Returning existing.`, {
          merchant,
        });
        const dupMerchant = await this.getMerchantByName(merchant.name);
        if (!dupMerchant) {
          throw new CIDError("MongoDB falsely reported a duplicate merchant", {
            details: { merchant },
          });
        }
        return dupMerchant;
      }
      throw err;
    }
  }

  public async updateMerchant(
    merchantID: string,
    update: UpdateFilter<Document>,
  ): Promise<IMerchant> {
    const wrapper = await this.getWrapper();
    // Update the last-updated timestamp
    if (!update.$set) {
      update.$set = {} as Document;
    }
    update.$set.updatedDateTime = new Date();
    await wrapper.updateByID(merchantID, update);
    // Return the merchant with all updates applied
    // @ts-expect-error TS2322
    return await this.getMerchantByID(merchantID);
  }

  public async addMergedID(merchantID: string, mergedID: string): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.insertToNestedArray(toMongoUUID(merchantID), "mergedIDs", toMongoUUID(mergedID));
  }

  /**
   * Note: We don't support deleting merchants outside of unit tests because the id values are referenced in expenses/insights.
   */
  public async deleteMerchant(merchantID: string): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteByID(merchantID);
  }

  /**
   * Note: We don't support deleting merchants outside of unit tests because the id values are referenced in expenses/insights.
   */
  public async deleteAllMerchants(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
