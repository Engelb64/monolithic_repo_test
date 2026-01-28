import { Readable, Transform } from "stream";
import type { bool } from "aws-sdk/clients/signer";
import _ from "lodash";
import { DateTime } from "luxon";

import { type ICard } from "@core/cards-sdk";
import {
  APPROVED_STATUSES,
  FieldUIType,
  SUBMITTED_STATUSES,
  UNSUBMITTED_OOP_STATUSES,
  Users,
  type ExpenseStatusType,
  type ICostCenter,
  type IExpense,
  type IExpenseFields,
  type IExpenseType,
  type IGeneralLedgerAccount,
  type IOrganization,
  type TravelInsightsViewName,
} from "@core/center-sdk";
import { CIDError, Time, Utils, type IContext, type IPaginatedResponse } from "@core/common";
import { getEventStore } from "@core/dynamodb";

import { ExportFields, type IExportFormField } from "./ExportFields";
import { Utils as ReporterUtils } from "./reporters/utils";
import { DateType, JobStatus, ScheduledJobType, type IExportJob } from "./validators";

const getItemsLimit = 1000;
// At 1,000 we were seeing max payload size errors
// Bringing it down to 600 should alleviate that
const getExpensesLimit = 600;

type IExportUser = {
  ID: string;
  firstName: string;
  lastName: string;
  employeeID?: string;
};

export type IExportExpense = {
  cardLast4: string;
  employeeID: string;
  lastExportDateTime: string;
  fields?: {
    travel?: { bookerName?: string; travelerName?: string } & IExpenseFields["travel"];
  } & IExpenseFields;
  glCode?: string;
  glName?: string;
} & IExpense;

type GetReportBucketOutPathInput = {
  jobID?: string;
  orgID?: string;
  type?: string;
  year?: number;
};

type GetJobJSONFileStreamInput = {
  fileName: string;
  type: ScheduledJobType;
  jobID?: string;
};

type PrepareSplitsInput = {
  expenseFields: IExportFormField[];
  expenses: IExpense[];
  isInsightsExport?: boolean;
};

type GetExpensesInput = {
  org: IOrganization;
  orgID: string;
  dateType?: DateType;
  endDate?: string;
  filter?: string;
  isOOP?: boolean;
  limit?: number;
  offset?: string;
  project?: unknown;
  sortOrder?: boolean;
  startDate?: string;
  statuses?: ExpenseStatusType[];
  type?: ScheduledJobType;
  viewName?: TravelInsightsViewName;
};

type CreateGetExpensesStreamInput = {
  job: IExportJob;
  org: IOrganization;
  orgID: string;
  sortOrder?: boolean;
};

type WriteEventInput = {
  eventType: string;
  orgID: string;
  value: unknown;
};

export class Util {
  static readonly BOM = "\uFEFF";

  static getReportBucketTempPath(jobID?: string): string {
    return `jobs/${jobID}`;
  }

  static getReportBucketOutPath({ orgID, jobID, year, type }: GetReportBucketOutPathInput): string {
    return `private/${orgID}/${type}/${year}/${jobID}`;
  }

  static getCreditStatementFilePath(orgID: string, year: string): string {
    return `private/${orgID}/statements/${year}`;
  }

  static getS3JobOutFolder(job: IExportJob): string {
    return Util.getReportBucketOutPath({
      orgID: job.orgID,
      jobID: job.ID,
      year: (Time.parseDate(job.yearAndMonth) ?? DateTime.now())?.year,
      type: job.type,
    });
  }

  static getJobJSONFileStream(ctx: IContext, { jobID, type, fileName }: GetJobJSONFileStreamInput) {
    try {
      const root: string = Util.getReportBucketTempPath(jobID);
      let key: string;
      if ([ScheduledJobType.exports, ScheduledJobType.insights].includes(type)) {
        key = `${root}/${fileName}`;
      } else if (type === ScheduledJobType.changeReports) {
        key = `${root}/changes/${fileName}`;
      } else {
        const err = `Job type does not have a known json output path: ${type}`;
        ctx.logger.error(err);
        throw err;
      }
      ctx.logger.info(`Getting stream for ${fileName} at ${key}`, {
        bucket: ctx.config?.buckets?.reports,
        key,
      });

      if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.reports) {
        throw new Error("Missing S3UtilsV2 or reports bucket");
      }

      return ctx.params.s3UtilsV2.readFileStream(ctx.config.buckets.reports, key);
    } catch (err) {
      /* c8 ignore next */
      ctx.logger.error("getJobJSONFileStream error: ", CIDError.exposeErrorProperties(err));
      throw err;
    }
  }

  static makeFileName = (job: IExportJob, extension: string): string => {
    const name = job.type === ScheduledJobType.changeReports ? job.timeStamp : job.requestID;

    return `${name}.${extension}`;
  };

  static filterByStatus = (
    items: IExpense[],
    selectedStatuses: ExpenseStatusType[],
    isInsightsExport = false,
    ctx?: IContext,
  ) => {
    const filtered = items.filter((expense) => {
      const { status, isOOP } = expense;
      const includeStatuses = selectedStatuses.filter(
        (item) =>
          !isOOP || (isInsightsExport ? APPROVED_STATUSES : SUBMITTED_STATUSES).includes(item),
      );
      return includeStatuses.includes(status);
    });

    if (filtered.length === 0 && items.length > 0) {
      const statusBreakdown = items.reduce(
        (acc, exp) => {
          const key = `${exp.status}${exp.isOOP ? "-OOP" : ""}`;
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      );
      ctx?.logger.warn("filterByStatus filtered out all expenses", {
        totalItems: items.length,
        selectedStatuses,
        isInsightsExport,
        statusBreakdown,
      });
    }
    return filtered;
  };

  static prepareSplits = (
    ctx: IContext,
    { expenses, expenseFields, isInsightsExport = false }: PrepareSplitsInput,
  ) => {
    const exportableExpenses: IExpense[] = [];
    let parentProperties: string[] = [];
    const customExportFieldProperties: string[] = [];
    if (ctx.user.hasToggle("expense.export.formDriven")) {
      expenseFields.forEach((field) => {
        const propertyToUse = field.decorations?.property || field.property;
        if (field.checkParent) {
          parentProperties.push(propertyToUse);
        } else if (field.decorations?.property) {
          customExportFieldProperties.push(field.decorations.property);
        }
      });
      if (customExportFieldProperties.length > 0) {
        const arrayNotationProps = customExportFieldProperties.filter(
          (prop) => prop.indexOf("[") !== -1 && prop.indexOf("]") !== -1,
        );
        const basePropertiesFromArrayNotation = arrayNotationProps
          .map((prop) => {
            const [baseProperty] = prop.split("[");
            return baseProperty;
          })
          .filter(Boolean);
        const uniqueBaseProperties = basePropertiesFromArrayNotation.filter(
          (prop, index, self) => self.indexOf(prop) === index,
        );

        ctx.logger.info("Custom export fields found", {
          orgID: ctx.user.orgID,
          count: customExportFieldProperties.length,
          properties: customExportFieldProperties,
          isInsightsExport,
          arrayNotationCount: arrayNotationProps.length,
          basePropertiesToCopy: uniqueBaseProperties,
        });
      }
    } else {
      parentProperties = ["status", "transactionID", "postedDateTime"];
    }

    expenses.forEach((expense) => {
      const splitsTotalAmount = expense.splits?.reduce(
        (sum, split) => sum + (split.amount ?? 0),
        0,
      );
      // We need splits only after expense has been submitted and not parent expense itself
      if (UNSUBMITTED_OOP_STATUSES.includes(expense.status)) {
        // Before submission (top level expenses only)
        exportableExpenses.push(expense);
        return;
      }
      // Check for splits AND check to make sure that the splits add up to the expense amount
      if (
        (expense.splits?.length ?? 0) === 0 || // If this is an insights export, then an expense service will return only those splits that match the filter
        (isInsightsExport ? expense.areSplitsInDraft : splitsTotalAmount !== expense.amount)
      ) {
        // We need top level submitted expenses without splits
        exportableExpenses.push(expense);
        return;
      }

      expense.splits.forEach((splitExpense) => {
        // Generating a compound key for the split
        splitExpense.ID = expense.ID + " : " + splitExpense.ID;
        // Track base properties that need to be copied (for array notation like comments[0].message)
        const basePropertiesToCopy: string[] = [];
        parentProperties.forEach((pr) => {
          // For properties with array notation (e.g., comments[0].message), extract base property (comments)
          if (pr.indexOf("[") !== -1 && pr.indexOf("]") !== -1) {
            const [baseProperty] = pr.split("[");
            if (baseProperty && basePropertiesToCopy.indexOf(baseProperty) === -1) {
              basePropertiesToCopy.push(baseProperty);
            }
          } else {
            const parentValue = _.get(expense, pr);
            if (!_.isNil(parentValue)) {
              _.set(splitExpense, pr, parentValue);
            }
          }
        });

        customExportFieldProperties.forEach((pr) => {
          // For properties with array notation (e.g., comments[0].message), extract base property (comments)
          if (pr.indexOf("[") !== -1 && pr.indexOf("]") !== -1) {
            const [baseProperty] = pr.split("[");
            if (baseProperty && basePropertiesToCopy.indexOf(baseProperty) === -1) {
              basePropertiesToCopy.push(baseProperty);
            }
          } else {
            const splitValue = _.get(splitExpense, pr);
            if (_.isUndefined(splitValue)) {
              const parentValue = _.get(expense, pr);
              if (!_.isNil(parentValue)) {
                _.set(splitExpense, pr, parentValue);
              }
            }
          }
        });

        if (basePropertiesToCopy.length > 0 && isInsightsExport) {
          ctx.logger.info("Copying base properties with array notation to split", {
            expenseID: expense.ID,
            splitID: splitExpense.ID,
            baseProperties: basePropertiesToCopy,
            parentHasBaseProperties: basePropertiesToCopy.map((bp) => ({
              property: bp,
              hasValue: !!_.get(expense, bp),
              isArray: Array.isArray(_.get(expense, bp)),
              length: Array.isArray(_.get(expense, bp)) ? _.get(expense, bp).length : undefined,
            })),
          });
        }

        basePropertiesToCopy.forEach((baseProperty) => {
          const parentBaseValue = _.get(expense, baseProperty);
          if (!_.isUndefined(parentBaseValue) && !_.isNil(parentBaseValue)) {
            _.set(splitExpense, baseProperty, parentBaseValue);
            if (isInsightsExport) {
              const splitBaseValue = _.get(splitExpense, baseProperty);
              const copySuccess = !_.isUndefined(splitBaseValue) && !_.isNil(splitBaseValue);
              if (!copySuccess) {
                ctx.logger.warn("Failed to copy base property to split", {
                  expenseID: expense.ID,
                  splitID: splitExpense.ID,
                  baseProperty,
                  parentHasValue: !!parentBaseValue,
                  parentValueType: typeof parentBaseValue,
                  splitHasValue: copySuccess,
                });
              }
            }
          } else if (isInsightsExport) {
            ctx.logger.verbose("Base property not found in parent expense", {
              expenseID: expense.ID,
              splitID: splitExpense.ID,
              baseProperty,
            });
          }
        }); // The card property is needed to detect credit or debit

        if (expense.card) {
          splitExpense.card = expense.card;
        } // The report should output the expense creator, not the split creator

        if (splitExpense.userID !== expense.userID) {
          splitExpense.userFullName = expense.userFullName;
          splitExpense.userID = expense.userID;
        }

        exportableExpenses.push(splitExpense);
      });
    });

    if (customExportFieldProperties.length > 0 && exportableExpenses.length > 0) {
      const [sampleExpense] = exportableExpenses;
      const hasValues = customExportFieldProperties.some((prop) => {
        const value = _.get(sampleExpense, prop);
        return value !== undefined && value !== null && value !== "";
      });

      // Diagnostic: Check custom fields with array notation specifically
      const arrayNotationFields = customExportFieldProperties.filter(
        (prop) => prop.indexOf("[") !== -1 && prop.indexOf("]") !== -1,
      );
      const arrayFieldsCheck =
        arrayNotationFields.length > 0
          ? arrayNotationFields.map((prop) => {
              const [baseProperty] = prop.split("[");
              const baseValue = baseProperty ? _.get(sampleExpense, baseProperty) : undefined;
              const fieldValue = _.get(sampleExpense, prop);
              return {
                property: prop,
                baseProperty,
                hasBaseValue: baseValue !== undefined && baseValue !== null,
                baseValueIsArray: Array.isArray(baseValue),
                baseValueLength: Array.isArray(baseValue) ? baseValue.length : undefined,
                hasFieldValue: fieldValue !== undefined && fieldValue !== null && fieldValue !== "",
              };
            })
          : [];

      ctx.logger.info("Custom export fields sample check", {
        orgID: ctx.user.orgID,
        totalExpenses: exportableExpenses.length,
        hasValues,
        isInsightsExport,
        arrayNotationFieldsCount: arrayNotationFields.length,
        arrayFieldsCheck,
      });
    }

    return exportableExpenses;
  };

  static async getOrganizationByID(ctx: IContext, orgID: string): Promise<IOrganization> {
    try {
      const request = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "GET",
        "/v3.0/{organizationID}/private",
        ctx,
      );

      request.pathParams = {
        organizationID: orgID,
      };
      const org = await request.send();
      return org;
    } catch (err) {
      ctx.logger.error("Get Org failed", err);
      throw err;
    }
  }

  static async getExpenses(
    ctx: IContext,
    {
      orgID,
      org,
      dateType,
      endDate,
      filter,
      isOOP,
      limit,
      sortOrder,
      startDate,
      statuses,
      type,
      offset,
      viewName,
    }: GetExpensesInput,
  ): Promise<IPaginatedResponse<IExpense>> {
    try {
      // Allow reporter to retry getting next page of expenses up to 3 times in case of timeout
      // to account for cold starts, network hiccups and other temporary performance issues
      // We are seeing overall performance degradation of expense search since ElasticSearch to MongoDB migration
      return await Utils.retry(
        async () => {
          const request = Utils.getLambdaServiceRequest(
            "expenses",
            3,
            0,
            "GET",
            "/v3.0/private",
            ctx,
          );
          // Temporary increase timeout for requests to expenses service
          // until underlying sources of slow performance are identified and resolved.
          request.timeout = 25000;

          const isInsightsExport = type === ScheduledJobType.insights;
          const oopStatusesToInclude = isInsightsExport ? APPROVED_STATUSES : SUBMITTED_STATUSES;
          const insightsFilter = filter || "";
          const dateFilter = `${dateType}[range]:${startDate},${endDate};${insightsFilter}`;
          const view = isInsightsExport ? "insights-report" : "report";
          request.queryParams = {
            orgid: orgID,
            limit: limit ?? getExpensesLimit,
            filter: dateFilter,
            view: viewName ?? view,
            includeTransferStatus: !!org?.partnerFields?.dwolla,
          };
          if (offset) {
            request.queryParams.offset = offset;
          }
          if (!_.isNil(isOOP)) {
            request.queryParams.isoop = isOOP;
          }
          if (sortOrder) {
            request.queryParams.sortorder = "desc";
          }
          if (statuses?.length) {
            request.queryParams.status = statuses.join();
            if (isOOP || _.isNil(isOOP)) {
              request.queryParams.statusoop = statuses.filter((st) =>
                oopStatusesToInclude.includes(st),
              );
            }
          } else {
            return { items: [], responseOffset: undefined };
          }

          if (dateType) {
            request.queryParams.sortfield = dateType;
          }

          return await request.send();
        },
        (error) => {
          ctx.logger.info("Inside retry function", {
            error,
            orgID,
            typeOfError: typeof error,
            message: error.message,
          });
          return error?.message?.startsWith("Connection timed out after ");
        },
        3,
      );
    } catch (err) {
      ctx.logger.error("GetExpenses failed", { err, orgID, typeOfError: typeof err });
      throw err;
    }
  }

  static async getExpenseTypesMap(ctx: IContext): Promise<Record<string, IExpenseType>> {
    try {
      const request = Utils.getLambdaServiceRequest(
        "expenses",
        3,
        0,
        "GET",
        "/v3.0/expensetypes",
        ctx,
      );

      request.queryParams = { showdeleted: "true", showhidden: "true" };
      const expenseTypes = await request.send();
      return _.keyBy(expenseTypes, "ID");
    } catch (err) {
      ctx.logger.error("Failed to get expense types.", err);
      throw err;
    }
  }

  static async getGLCodesMap(ctx: IContext): Promise<Record<string, IGeneralLedgerAccount>> {
    try {
      const request = Utils.getLambdaServiceRequest("generalledger", 3, 0, "GET", "/v3.0", ctx);
      request.queryParams = { limit: 5000 };
      const glCodes = await request.send();
      return _.keyBy(glCodes.items, "ID");
    } catch (err) {
      ctx.logger.error("Failed to get gl codes.", err);
      throw err;
    }
  }

  static async getCostCentersMap(ctx: IContext): Promise<Record<string, ICostCenter>> {
    try {
      const request = Utils.getLambdaServiceRequest(
        "costcenters",
        3,
        0,
        "GET",
        "/v3.0/private",
        ctx,
      );

      const costCenters = await request.send();
      return _.keyBy(costCenters, "ID");
    } catch (err) {
      ctx.logger.error("Failed to get cost centers.", err);
      throw err;
    }
  }

  static async getAllUsersMap(ctx: IContext, orgID: string): Promise<Record<string, IExportUser>> {
    try {
      const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", ctx, {
        httpOptions: { timeout: 300000 },
      });

      // Supports up to 25k users. Update when private endpoint supports pagination
      request.queryParams = { orgid: orgID, properties: "ID,firstName,lastName,employeeID" };

      const usersList: IExportUser[] = await request.send();

      return _.keyBy(usersList, "ID");
    } catch (err) {
      ctx.logger.error("Failed to get all users map: ", err);
      throw err;
    }
  }

  static async getCard(
    ctx: IContext,
    orgID: string,
    offset?: string,
  ): Promise<{ items: ICard[]; responseOffset: string }> {
    const request = Utils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0/private", ctx, {
      httpOptions: { timeout: 300000 },
    });

    request.queryParams = offset
      ? { orgid: orgID, limit: getItemsLimit, offset }
      : { orgid: orgID, limit: getItemsLimit };
    const cards = await request.send();
    return { items: cards.items, responseOffset: cards.pagination.offset };
  }

  static async getAllCards(ctx: IContext, orgID: string): Promise<ICard[]> {
    try {
      ctx.logger.info(`Attempting to get all cards for org ${orgID}`);
      let cards: ICard[] = [];
      let cardsOffset: string | undefined;
      do {
        const { items, responseOffset } = await Util.getCard(ctx, orgID, cardsOffset);
        ctx.logger.info(`Retreived ${items.length} cards for org ${orgID}`);
        cardsOffset = responseOffset;
        if (items.length !== 0) {
          cards = [...cards, ...items];
        }
      } while (cardsOffset !== null);
      ctx.logger.info(`Retreived all ${cards.length} cards for org ${orgID}`);
      return cards;
    } catch (error) {
      ctx.logger.error("Failed to get cards.", { error });

      throw error;
    }
  }

  static quoteValue = (value: string) => `"${String(value).replace(/"/g, '""') || value}"`;

  static parseJobDatesForFile = (job: IExportJob) => ({
    startDate: Time.parseDateTime(job.startDate)?.setZone(Time.Zone.ComData).toFormat("MM-dd-yyyy"),
    endDate: Time.parseDateTime(job.endDate)?.setZone(Time.Zone.ComData).toFormat("MM-dd-yyyy"),
  });

  static createGetExpensesStream = (
    ctx: IContext,
    { job, orgID, org, sortOrder }: CreateGetExpensesStreamInput,
  ) => {
    const {
      ID: jobID,
      filterByDate = DateType.postedDateTime,
      expenseStatuses,
      isOOP,
      filter,
      type,
      viewName,
    } = job;
    const startDate = Time.parseDateTime(job.startDate)?.startOf("day").toISO();
    const endDate = Time.parseDateTime(job.endDate)?.endOf("day").toISO();

    let offset: string | undefined;
    let gatheredExpenses = 0;
    let currentLimit = getExpensesLimit;

    ctx.logger.info("Getting expenses with the params:", {
      jobID,
      dateType: filterByDate,
      startDate,
      endDate,
      statuses: expenseStatuses,
      isOOP,
      sortOrder,
      filter,
      type,
      viewName,
      limit: currentLimit,
    });
    return new Readable({
      objectMode: true,
      async read() {
        const attemptRead = async () => {
          try {
            const {
              items,
              pagination: { offset: responseOffset, totalItems },
            } = await Util.getExpenses(ctx, {
              orgID,
              org,
              dateType: filterByDate,
              startDate,
              endDate,
              statuses: expenseStatuses,
              isOOP,
              limit: currentLimit,
              sortOrder,
              filter,
              type,
              offset,
              viewName,
            });

            ctx.logger.info("Expenses fetched", {
              jobID,
              itemsCount: items?.length || 0,
              totalItems,
              hasMorePages: !!responseOffset,
              currentOffset: offset,
              nextOffset: responseOffset,
              limit: currentLimit,
            });

            // Diagnostic log for date range issue
            if (items && items.length > 0) {
              ctx.logger.verbose("Expenses sample", {
                jobID,
                sampleIDs: items.slice(0, 3).map((e) => e.ID),
                sampleDates: items.slice(0, 3).map((e) => e.postedDateTime),
                sampleStatuses: items.slice(0, 3).map((e) => e.status),
              });
            }

            // Log when no results found to diagnose the issue
            if (totalItems === 0 && !offset) {
              ctx.logger.error("NO EXPENSES FOUND - Possible date range issue", {
                jobID,
                startDate,
                endDate,
                filterByDate,
                expenseStatuses,
                filter,
                isOOP,
              });
            }

            offset = responseOffset ?? undefined;

            const isLastPage =
              _.isNil(responseOffset) ||
              responseOffset === "" ||
              responseOffset === "null" ||
              responseOffset === "undefined";

            if (items?.length > 0) {
              gatheredExpenses += items.length;

              await ReporterUtils.updateJobStatus(ctx, job, {
                ID: jobID,
                orgID,
                status: JobStatus.pending,
                progress: {
                  type: "expense_gathering",
                  total: totalItems,
                  gathered: gatheredExpenses,
                },
              });

              this.push(items);
            } else if (!isLastPage) {
              // this should not ever happen - so logging as warning
              // All relevant information such as jobID and offset
              // is already logged in previous "Expenses fetched" message
              ctx.logger.warn("Empty page received");
            }

            if (isLastPage) {
              // No items and no more pages - end the stream
              this.push(null);
            }
          } catch (err) {
            const errorProperties = CIDError.exposeErrorProperties(err); // Access error properties directly from err (which may have HTTP error structure)
            const errAny: any = err;
            const errorBody: any = errAny?.body || errAny?.response?.body || {};
            const errorProps: any = errorProperties || {};
            const errorMessage: string =
              errorBody?.errorMessage || errorBody?.message || errorProps?.message || "";
            const errorType: string = errorBody?.errorType || errorProps?.errorType || "";
            const statusCode: number =
              errAny?.statusCode || errAny?.status || errorProps?.statusCode || 0; // Detect ResponseSizeTooLarge error and retry with smaller limit

            const isPayloadTooLarge =
              statusCode === 500 &&
              (errorType === "Function.ResponseSizeTooLarge" ||
                errorMessage.includes("Response payload size exceeded") ||
                errorMessage.includes("ResponseSizeTooLarge"));

            if (isPayloadTooLarge && currentLimit > 50) {
              // Reduce limit by half and retry
              const previousLimit = currentLimit;
              currentLimit = Math.floor(currentLimit / 2);
              ctx.logger.warn("Response payload too large, retrying with smaller limit", {
                jobID,
                previousLimit,
                newLimit: currentLimit,
                offset,
                errorMessage,
                errorType,
              });

              // Wait before retrying to prevent stack overflows and ensure
              // Retry the same page with reduced limit
              // The stream waits for the eventual 'push'
              await Utils.wait(100);
              await attemptRead();
            } else {
              ctx.logger.error("Error fetching expenses", {
                error: errorProperties,
                offset,
                jobID,
                currentLimit,
              });

              this.push(null);
            }
          }
        };
        // Initiate the process
        await attemptRead();
      },
    });
  };

  /**
   * Apply mapping rules to expenses for fields with useMultiSetMap enabled
   * This is isolated to prevent failures from affecting the overall export process
   */
  private static async applyMappingRulesToExpenses(
    ctx: IContext,
    job: IExportJob,
    expenses: IExpense[],
    exportFieldsMap: IExportFormField[],
  ): Promise<void> {
    const fieldsWithMappingRules = exportFieldsMap.filter(
      (f) => f.useMultiSetMap || f.decorations?.useMultiSetMap,
    );

    if (fieldsWithMappingRules.length === 0) {
      return;
    }

    ctx.logger.info("Applying mapping rules during export", {
      jobID: job.ID,
      fieldsWithMappingRules: fieldsWithMappingRules.length,
      fieldProperties: fieldsWithMappingRules.map((f) => f.property || f.decorations?.property),
      expenseCount: expenses.length,
    });

    try {
      const { ExpensePolicies } = await import("../../policies/src/engine/ExpensePolicies");
      const { ExpenseEvaluationRuleType } = await import("../../policies/src/Types");

      await Promise.all(
        expenses.map(async (expense) => {
          try {
            const changes = await ExpensePolicies.executePolicyRules({
              orgID: job.orgID,
              expense: expense as IExpense,
              ctx,
              ruleTypesToExecute: [ExpenseEvaluationRuleType.MappingRules],
            });

            if (changes?.update) {
              _.merge(expense, changes.update);
              ctx.logger.verbose("Applied mapping rule changes to expense", {
                expenseID: expense.ID,
                updatedFields: Object.keys(changes.update),
              });
            }
          } catch (error) {
            ctx.logger.warn("Failed to apply mapping rules for expense during export", {
              expenseID: expense.ID,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }),
      );
    } catch (error) {
      ctx.logger.error("Failed to import or apply mapping rules during export", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  static createTransformExpensesStream = (
    ctx: IContext,
    job: IExportJob,
    additionalData: {
      cards: ICard[];
      costCentersMap: Record<string, ICostCenter>;
      expenseTypesMap: Record<string, IExpenseType>;
      exportFieldsMap: IExportFormField[];
      glCodesMap: Record<string, IGeneralLedgerAccount>;
      usersMap: Record<string, IExportUser>;
    },
  ) => {
    const { usersMap, costCentersMap, glCodesMap, expenseTypesMap, cards, exportFieldsMap } =
      additionalData;
    const isInsightsExport = job.type === ScheduledJobType.insights;
    return new Transform({
      objectMode: true,
      transform(expenses: IExportExpense[], encoding, callback) {
        ctx.logger.info(`Transform expenses ${expenses.length}`);

        try {
          if (!job.expenseStatuses) {
            throw new Error("Missing expense statuses");
          }

          let expensesToProcess = Util.filterByStatus(
            expenses,
            job.expenseStatuses,
            isInsightsExport,
            ctx,
          );

          // Diagnostic log for date range issue
          if (expenses.length !== expensesToProcess.length) {
            ctx.logger.info("Expenses filtered by status", {
              jobID: job.ID,
              totalBefore: expenses.length,
              totalAfter: expensesToProcess.length,
              filteredOut: expenses.length - expensesToProcess.length,
              filteredOutSample: expenses
                .filter((e) => !expensesToProcess.some((et) => et.ID === e.ID))
                .slice(0, 5)
                .map((e) => ({ id: e.ID, status: e.status })),
            });
          }

          // Exclude rejected readyToPost (archived) OOP expenses
          const beforeRejectedFilter = expensesToProcess.length;
          expensesToProcess = expensesToProcess.filter(
            (result) =>
              !result.isOOP || result.status !== "readyToPost" || _.isNil(result.rejectedDateTime),
          );

          // Diagnostic log for rejected filter
          if (beforeRejectedFilter !== expensesToProcess.length) {
            ctx.logger.info("Expenses filtered by rejected readyToPost", {
              jobID: job.ID,
              totalBefore: beforeRejectedFilter,
              totalAfter: expensesToProcess.length,
              filteredOut: beforeRejectedFilter - expensesToProcess.length,
            });
          }

          const customFieldsCount = exportFieldsMap.filter((f) => f.decorations?.property).length;
          if (customFieldsCount > 0) {
            ctx.logger.info("Processing export with custom fields", {
              orgID: job.orgID,
              jobID: job.ID,
              isInsightsExport,
              customFieldsCount,
            });
          }

          expensesToProcess = Util.prepareSplits(ctx, {
            expenses: expensesToProcess,
            expenseFields: exportFieldsMap,
            isInsightsExport,
          });

          // Diagnostic log for date range issue
          ctx.logger.verbose("Expenses after prepareSplits", {
            jobID: job.ID,
            totalExpenses: expensesToProcess.length,
          });
          // Only the mapping-rules + iteration need async; rest of transform stays sync.
          // eslint-disable-next-line @typescript-eslint/no-floating-promises
          void (async () => {
            try {
              await Util.applyMappingRulesToExpenses(ctx, job, expensesToProcess, exportFieldsMap);
              for (const expense of expensesToProcess as IExportExpense[]) {
                try {
                  const user = usersMap[expense.userID];
                  const travelerID = expense.fields?.travel?.travelerID;
                  const bookerUserID = expense.fields?.travel?.booking?.bookerUserID;
                  const traveler = travelerID && usersMap[travelerID];
                  const booker = bookerUserID && usersMap[bookerUserID];

                  if (traveler) {
                    expense.fields ??= {};
                    expense.fields.travel ??= {};
                    expense.fields.travel.travelerName = `${traveler.firstName} ${traveler.lastName}`;
                  }
                  if (booker) {
                    expense.fields ??= {};
                    expense.fields.travel ??= {};
                    expense.fields.travel.bookerName = `${booker.firstName} ${booker.lastName}`;
                  }

                  // Inverted condition here to reduce nesting and add warning that user is not found for expense
                  // Before this change such expenses were actually skipped from further processing!
                  if (!user) {
                    ctx.logger.warn(
                      `Missing user ${expense.userID} data in cache for expense ${expense.ID}.`,
                    );
                  }

                  const costCenter = costCentersMap[expense.costCenterID];
                  if (costCenter) {
                    expense.costCenterName = costCenter.name;
                  }

                  expense.userFullName = user ? `${user?.firstName} ${user?.lastName}` : "";
                  let expenseTypeName: string | undefined = "";
                  let expenseGLCode: string | undefined = "";
                  let expenseGLName: string | undefined = "";

                  if (expense.expenseTypeID && expenseTypesMap[expense.expenseTypeID]) {
                    expenseTypeName = expenseTypesMap[expense.expenseTypeID]?.name;
                    const glCodeID = _.has(expenseTypesMap[expense.expenseTypeID], "glCode")
                      ? expenseTypesMap[expense.expenseTypeID]?.glCode.ID
                      : expenseTypesMap[expense.expenseTypeID]?.glCodeID;

                    if (glCodeID) {
                      const glCode = glCodesMap[glCodeID];
                      if (glCode) {
                        expenseGLCode = glCode.code;
                        expenseGLName = glCode.name;
                      } else {
                        ctx.logger.verbose(
                          `Missing GL Code Mapping ${glCodeID} for expense ${expense.ID} with expenseType ${expense.expenseTypeID}`,
                        );
                        expenseGLCode = "Missing Mapping";
                        expenseGLName = "Missing Mapping";
                      }
                    }
                  }
                  expense.glCode = expenseGLCode;
                  expense.glName = expenseGLName;
                  if (!expense.expenseTypeName) {
                    expense.expenseTypeName = expenseTypeName;
                  }

                  if (expense.card) {
                    // if the expense has the last4 and it's not the last 4 characters of 'undefined' then use it
                    if (expense.card.last4 && expense.card.last4 !== "ined") {
                      // Credit expenses include the last4
                      expense.cardLast4 = expense.card.last4;
                    } else {
                      // Debit expenses - find match from card referenceID's
                      const card = _.find(
                        cards,
                        (c) => expense.card?.referenceID === c.cardReferenceID,
                      );
                      expense.cardLast4 = card?.last4 ?? "N/A";
                    }
                  } else {
                    // OOP/Mileage expenses
                    expense.cardLast4 = "N/A";
                  }
                  // CV3-6628 Export Employee ID to csv export
                  expense.employeeID = user?.employeeID ?? "";

                  const isExportDateTimeFieldExist = exportFieldsMap.some(
                    (field) => !field.property && field.uiType === FieldUIType.dateField,
                  );
                  // Must save the last value of the Export Date/Time field for the change report (https://centerid.atlassian.net/browse/CV3-18356)
                  if (
                    ctx.user.hasToggle("expense.export.formDriven") &&
                    isExportDateTimeFieldExist
                  ) {
                    expense.lastExportDateTime = expense.lastExportDateTime || Time.now();
                  }
                  this.push(expense);
                } catch (expenseErr) {
                  ctx.logger.warn("Skipping corrupted expense", {
                    expenseID: expense.ID,
                    error: CIDError.exposeErrorProperties(expenseErr),
                    jobID: job.ID,
                  });
                }
              }
              callback();
            } catch (err) {
              /* c8 ignore next */
              ctx.logger.error("Error in transform expenses stream", {
                error: CIDError.exposeErrorProperties(err),
                expensesCount: expenses?.length,
                jobID: job.ID,
              });
              callback();
            }
          })();
        } catch (err) {
          /* c8 ignore next */
          ctx.logger.error("Error in transform expenses stream", {
            error: CIDError.exposeErrorProperties(err),
            expensesCount: expenses?.length,
            jobID: job.ID,
          });
          callback();
        }
      },
    });
  };

  static async prepareJSON(ctx: IContext, job: IExportJob, isDescOrder?: bool) {
    try {
      await ReporterUtils.updateJobStatus(ctx, job, {
        ID: job.ID,
        orgID: job.orgID,
        status: JobStatus.pending,
        progress: {
          type: "additional_info_gathering",
        },
      });

      // Removed promise all. AWS SDK does not handle parallel lambda calls nicely sometimes causing 2 minute timeouts before retrying.
      // Not to mention that promise all (used like before) ruined all type annotations
      const org = await Util.getOrganizationByID(ctx, job.orgID);
      const usersMap = await Util.getAllUsersMap(ctx, job.orgID);
      const cards = await Util.getAllCards(ctx, job.orgID);
      const costCentersMap = await Util.getCostCentersMap(ctx);
      const expenseTypesMap = await Util.getExpenseTypesMap(ctx);
      const glCodesMap = await Util.getGLCodesMap(ctx);
      const exportFieldsMap = await ExportFields.init(ctx, job.orgID, job.viewName);

      if (job.requestedByUser) {
        const caller = await Users.getByID_private(job.requestedByUser, ctx, job.orgID);
        ctx.user = caller ?? ctx.user;
      }

      const dataStream = Util.createGetExpensesStream(ctx, {
        job,
        orgID: job.orgID,
        org,
        sortOrder: isDescOrder,
      });

      const transformStream = Util.createTransformExpensesStream(ctx, job, {
        usersMap,
        costCentersMap,
        glCodesMap,
        expenseTypesMap,
        cards,
        exportFieldsMap,
      });

      return { dataStream, transformStream };
    } catch (err) {
      /* c8 ignore next */
      ctx.logger.error("prepareJSON error: ", { error: CIDError.exposeErrorProperties(err) });
      throw err;
    }
  }

  static async writeEvent(ctx: IContext, { eventType, orgID, value }: WriteEventInput) {
    try {
      const eventStore = getEventStore(ctx);
      const event = eventStore.createEvent(eventType, orgID, value);
      ctx.logger.info("Reporter event...", JSON.stringify(event));

      await eventStore.writeEvent(event, ctx);
    } catch (err) {
      ctx.logger.error("Writing event to the event bus store...", err);
      throw err;
    }
  }
}
