import { HttpService } from "@nestjs/axios";
import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SQSEvent } from "aws-lambda";
import { plainToClass } from "class-transformer";
import { catchError, firstValueFrom } from "rxjs";

import { FlagSourceEnum, IExpense } from "@core/center-sdk";
import { AxiosError } from "@core/common";
import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { InsightsFilterDto } from "../insights/dto";
import { TinybirdAppendResponse, TinybirdExpenseDto } from "./dto/TinybirdExpense.dto";

export type FilterQueryParams = Record<string, string | string[]>;
type CustomFieldsFilter = {
  key: string;
  val: string[];
};

@Injectable()
export class TinybirdService {
  private readonly token: string;
  private readonly baseUrl: string;
  constructor(
    private readonly logger: AppLogger,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>("TINYBIRD_BASE_URL")!;
    this.token = this.configService.get<string>("TINYBIRD_TOKEN")!;
  }

  async query<T>(ctx: ContextDto, pipeName: string, requestBody: FilterQueryParams): Promise<T> {
    const url = `${this.baseUrl}/pipes/${pipeName}.json`;
    const { data } = await firstValueFrom(
      this.httpService
        .post<T>(url, requestBody, {
          headers: {
            Authorization: `Bearer ${this.token}`,
          },
        })
        .pipe(
          catchError((error: AxiosError) => {
            const errorMessage = "Query request to tinybird failed.";
            const logBody = {
              requestBody,
              pipeName,
              response: error?.response?.data || "Unknown",
            };
            this.logger.error(ctx, errorMessage, logBody);
            throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
          }),
        ),
    );
    return data;
  }

  /**
   * Inserts expense record to TinyBird pipe
   * @param ctx
   * @param requestBody
   * @returns
   */
  async append(ctx: ContextDto, records: TinybirdExpenseDto[]): Promise<TinybirdAppendResponse> {
    this.logger.verbose(ctx, "appending expense to tinybird", { records });
    const body = records.map((r) => JSON.stringify(r)).join("\n");
    const { data } = await firstValueFrom(
      this.httpService
        .post<TinybirdAppendResponse>(`${this.baseUrl}/events?name=expenses_landing`, body, {
          headers: {
            Authorization: `Bearer ${this.token}`,
          },
        })
        .pipe(
          catchError((error: AxiosError) => {
            const logBody = {
              records,
              response: error?.response?.data || "Unknown",
            };
            this.logger.error(ctx, "Append request to tinybird failed.", logBody);
            throw HttpStatus.INTERNAL_SERVER_ERROR;
          }),
        ),
    );
    return data;
  }

  async handleExpenseSQSMessage(ctx: ContextDto, event: SQSEvent): Promise<HttpStatus> {
    this.logger.verbose(ctx, "sqs event received", { event });
    // Create an array of promises
    const results = await Promise.all(
      event.Records.map(async (record) => {
        // TODO: Validate as an expense here
        this.logger.verbose(ctx, "parsing message from Record", { record });
        const { body: message } = JSON.parse(record.body);
        this.logger.verbose(ctx, "Processing message", { message });

        if (message.operation === "update") {
          // TODO: Modify payload to use Tinybird's bulk update endpoint instead of sending one at a time
          const updatedRecords = this.convertExpenseToTinybirdFormat(message.updatedSnapshot);
          if (!updatedRecords.length) {
            this.logger.error(
              ctx,
              "something went wrong processing the message into tinybird format",
              { record, updatedRecords },
            );
            return undefined;
          }
          this.logger.verbose(ctx, "converted expense to tinyBird format", { updatedRecords });
          const result = await this.append(ctx, updatedRecords);
          return result;
        } else {
          this.logger.verbose(ctx, "an unhandled operation was received, skipping", { record });
          return undefined;
        }
      }),
    );
    this.logger.verbose(ctx, "processed all Records", { results });
    return Promise.resolve(HttpStatus.OK);
  }

  private convertExpenseToTinybirdFormat(expense: IExpense): TinybirdExpenseDto[] {
    return [expense].flatMap<TinybirdExpenseDto>((expenseToFormat) => {
      const formattedExpenses: TinybirdExpenseDto[] = [];
      const newExpense = this.formatExpense(expenseToFormat);

      if (newExpense) {
        formattedExpenses.push(newExpense);
      }

      if (expenseToFormat.splits?.length) {
        formattedExpenses.push(
          ...(expenseToFormat.splits
            .map((split) => this.formatExpense(expenseToFormat, split))
            .filter(Boolean) as TinybirdExpenseDto[]),
        );
      }

      return formattedExpenses;
    });
  }

  private formatExpense(expense: IExpense, split?: IExpense) {
    const baseProps = new Set([
      "ID",
      "orgID",
      "amount",
      "approvedDateTime",
      "costCenterID",
      "costCenterName",
      "dateTime",
      "expenseTypeID",
      "expenseTypeName",
      "hasTravelRelatedMerchant",
      "isASplit",
      "isApproved",
      "isMileage",
      "isOOP",
      "isPersonal",
      "isTransactionSettled",
      "lastEventTimeStamp",
      "merchant",
      "merchantData",
      "paymentType",
      "postedDateTime",
      "purpose",
      "rejectedDateTime",
      "status",
      "transactionID",
      "tripID",
      "userFirstName",
      "userFullName",
      "userID",
      "userLastName",
    ]);

    const parentExpenseProps = new Set(["areSplitsInDraft", "hasPersonalSplits", "hasSplits"]);
    const {
      fields,
      flags = [],
      ID,
      merchant: {
        categoryCode: merchantCategoryCode,
        ID: merchantID,
        logoUri: merchantLogo,
        name: merchantName,
      },
    } = expense;

    const hasTravelPolicyFlag = flags?.some((flag) => flag.source === FlagSourceEnum.travelPolicy);

    const newExpense: Partial<TinybirdExpenseDto> = {
      customFields: this.getCustomFields(expense, split),
      isCompliant: String(!hasTravelPolicyFlag),
      bookingType: fields?.travel?.booking?.type,
      bookingPlatform: fields?.travel?.booking?.platform,
      travelerID: fields?.travel?.travelerID,
      merchantCategoryCode: merchantCategoryCode ?? undefined,
      merchantID,
      merchantLogo,
      merchantName,
    };

    // Ignore not travel related expenses
    if (!newExpense.bookingType || !newExpense.bookingPlatform) return null;

    baseProps.forEach((prop) => {
      const value = split?.[prop] ?? expense[prop];
      if (typeof value === "boolean") {
        newExpense[prop] = String(value);
      } else if (value !== undefined && value !== null) {
        newExpense[prop] = typeof value === "object" ? JSON.stringify(value) : value;
      }
    });

    parentExpenseProps.forEach((prop) => {
      let value = expense[prop];
      if (split) {
        value = "false";
      } else {
        const isValidType = typeof value === "boolean";
        value = isValidType ? String(value) : undefined;
      }
      newExpense[prop] ??= value;
    });

    if (split) {
      newExpense.parentID = ID;
    }

    const formattedExpense = plainToClass(TinybirdExpenseDto, newExpense);

    return formattedExpense;
  }

  private getCustomFields(
    { customFields, customFieldsValueIDs }: IExpense,
    split?: IExpense,
  ): string {
    const { customFields: splitCustomFields, customFieldsValueIDs: splitCustomFieldsValueIDs } =
      split ?? {};

    const customFieldsUpdated = splitCustomFields ?? customFields;
    const customFieldsValueIDsUpdated = splitCustomFieldsValueIDs ?? customFieldsValueIDs;

    return JSON.stringify(customFieldsValueIDsUpdated ?? customFieldsUpdated);
  }

  public formatFiltersToQueryParams(
    ctx: ContextDto,
    filters: InsightsFilterDto[] = [],
  ): FilterQueryParams {
    const filterQueryParams: FilterQueryParams = {};
    const customFieldsFilters: CustomFieldsFilter[] = [];

    const insightsViewerOfSet = new Set(
      ctx.user.insightsViewerOf?.costCenters?.map(({ ID }) => ID) ?? [],
    );

    const hasCostCenterRestriction = insightsViewerOfSet.size > 0;

    filters.forEach(({ property, values }) => {
      if (property.toLowerCase().startsWith("customfields")) {
        const [, cleanProperty = ""] = property.split(".");
        const filter: CustomFieldsFilter = { key: cleanProperty, val: values };
        customFieldsFilters.push(filter);
      } else if (hasCostCenterRestriction && property === "costCenterID") {
        const filteredValues = values.filter((value) => insightsViewerOfSet.has(value));
        filterQueryParams[property] = filteredValues;
      } else {
        filterQueryParams[property] = values;
      }
    });

    if (hasCostCenterRestriction && !filterQueryParams.costCenterID?.length) {
      filterQueryParams.costCenterID = [...insightsViewerOfSet.values()];
    }

    if (customFieldsFilters.length) {
      filterQueryParams.customFieldsFilter = JSON.stringify(customFieldsFilters);
    }
    return filterQueryParams;
  }
}
