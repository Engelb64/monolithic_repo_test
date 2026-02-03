import { Writable } from "stream";
import _ from "lodash";

import { extract } from "@core/cache-injector";
import type { CardTemplate } from "@core/card-templates-sdk";
import { getCardTemplatesByOrgIDAndName } from "@core/card-templates-sdk/src/server";
import {
  CardBehavior,
  CardStatus,
  ExportCardLimitFrequency,
  ExportCardLockStatus,
  type ICard,
  type TCardBehavior,
} from "@core/cards-sdk";
import { Card, Permissions as UserPermissions } from "@core/center-sdk";
import type { IUserWelcomeEmail, TImportUsersResponse } from "@core/center-sdk/src/users/types";
import {
  AccessChecker,
  Constraints,
  EmailStatus,
  FeatureTogglesV2,
  isValidEmail,
  Permissions,
  RoleCode,
  Time,
  UserAdapter,
  UserBase,
  UserReimbursementPolicies,
  Utils,
  type IAddress,
  type IContext,
  type IUser,
  type IUserReference,
  type IUserWithData,
} from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import type { IDBEventItem } from "@core/dynamodb";
import { createWritableToNull, startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";
import { ApiResponse } from "@core/service";

import AuthProviderCreateUserContextFactory from "./authProviderUtils/createUserContext";
import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import Snapshotter from "./snapshotter";
import { ALLOWED_IMPORT_SERVICES, UserUtilities } from "./utils";

// NOTE:  v5.5.1 will not build if we use import. It will for 4.x, but then we get
//        package-sync errors. Using the following allows us to stay on the 5.5.1
//        version, while also passing package-sync check.
//
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ObjectId } = require("bson");

type ImportDelegatesInput = {
  fileName: string;
  orgID: string;
  externalBucket?: string;
  range?: { from: number; to: number };
};

type ProcessExistingUserRecordInput = {
  activeCostCenters;
  cards;
  costCentersObject;
  duplicatedCostCenters;
  isTravelToggleEnabled: boolean;
  orgID;
  record;
  updateTmcUsers;
  userData;
  welcomeEmailsUsers;
  allowAdvancedMccControls?: boolean;
  allowBulkAdminLock?: boolean;
  allowScheduledCardLimits?: boolean;
  isMultiEntityEnabled?: boolean;
  isSpotnanaBulkDefaultApproverEnabled?: boolean;
};

type ProcessNewUserRecordInput = {
  activeCostCenters;
  cards;
  costCentersObject;
  duplicatedCostCenters;
  isMultiEntityEnabled: boolean;
  isTravelToggleEnabled: boolean;
  orgID;
  record;
  welcomeEmailsUsers;
  allowAdvancedMccControls?: boolean;
  allowBulkAdminLock?: boolean;
  allowScheduledCardLimits?: boolean;
};

type FetchUserInput = {
  email: string;
  isMultiEntityEnabled?: boolean;
  orgID?: string;
  userID?: string;
};

type AddErrorHeadersInput = {
  errFileKey: string;
  fileName: string;
  maxCountErr: number;
  externalBucket?: string;
};

type ImportUsersInput = {
  fileName: string;
  orgID: string;
  externalBucket?: string;
  range?: { from: number; to: number };
  requestedByUser?: string;
};

type ValidateUserToImportInput = {
  existingUserByEmail: IUser | null;
  isMultiEntityEnabled: boolean;
  isSupportUser: boolean;
  orgID: string;
  record: Record<string, any>;
  userData: IUser | null;
};

type UpdateUsersFileDataInput = {
  fileName: string;
  externalBucket?: string;
  requestedByUser?: string;
};

type SanctionScreeningMessage = {
  eventType: "incremental_info_requested";
  orgID: string;
  timestamp: string;
  userID: string;
};

const REQUIRED_SINGULAR_COLUMNS = [
  "firstName",
  "lastName",
  "emailAddress",
  "employeeID",
  "phone",
  "FM",
  "orderCard",
  "cardLimit",
  "defaultApprover",
  "address1",
  "address2",
  "city",
  "state",
  "zipCode",
  "country",
  "defaultCostCenter",
];

const REQUIRED_MULTI_COLUMNS = [];

const REQUIRED_COLUMNS = [...REQUIRED_SINGULAR_COLUMNS, ...REQUIRED_MULTI_COLUMNS];

const SINGULAR_COLUMNS = [
  ...REQUIRED_SINGULAR_COLUMNS,
  "welcomeEmail",
  "reimbursementPolicy",
  "ID",
];

const MULTI_COLUMNS = [
  ...REQUIRED_MULTI_COLUMNS,
  "costCenters",
  "delegateTo",
  "insightsCostCenter",
  "error",
];

const ALL_COLUMNS = [...SINGULAR_COLUMNS, ...MULTI_COLUMNS];

const CRITICAL_ERRORS = [
  "User will not be created - invalid email address",
  "User will not be created - email already in use",
  "User will not be created - First Name contains invalid characters",
  "User will not be created - Last Name contains invalid characters",
  "User will not be created - First Name over 15 characters",
  "User will not be created - Last Name over 20 characters",
  "User will not be created - Invalid Default Cost Center",
  "User will not be created - Missing Default Cost Center",
  "User will not be created - Duplicate Default Cost Center",
  "User will not be created - Firstname is required field",
  "User will not be created - Lastname is required field",
  "User will not be created - Country must be US, USA, Canada, CA, United States",
  "User will not be created - Zip Code must be numeric",
  "User will not be created - State must be a valid 2 letter code",
  "User will not be created - Address 1 has over 30 characters",
  "User will not be created - Address 2 has over 30 characters",
  "User will not be created - Zip Code has over 30 characters",
  "User will not be created - City has over 30 characters",
  "User will not be created - State has over 30 characters",
  "User will not be created - Country has over 30 characters",
  "User will not be created - Address 1 is not provided",
  "User will not be created - Zip Code is not provided",
  "User will not be created - City is not provided",
  "User will not be created - State is not provided",
  "User will not be created - Country is not provided",
];

enum CONSTANTS {
  NO = "no",
  YES = "yes",
}

export class ImportUsers {
  static getBucketName(ctx: IContext) {
    const dbEnv = ctx.env.toLowerCase();
    return `cid-${dbEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
  }

  static async getUsersFileURI(ctx: IContext, fileName: string, contentType: string): Promise<any> {
    const bucket = ImportUsers.getBucketName(ctx);
    ctx.logger.verbose(`Getting user URI for file: ${fileName}`);
    const filePath = `${Utils.newID()}/${fileName}`;
    return {
      fileID: filePath,
      // @ts-expect-error TS18048
      URI: await ctx.params.s3UtilsV2.getSignedUrl(
        bucket,
        "putObject",
        `users/${filePath}`,
        contentType,
      ),
    };
  }

  static async updateUsersFileData(
    ctx: IContext,
    { fileName, externalBucket, requestedByUser }: UpdateUsersFileDataInput,
  ) {
    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const bucket = externalBucket || ImportUsers.getBucketName(ctx);
      const key = externalBucket ? fileName : `users/${fileName}`;
      const extension = ImportUsers.getExtension(key);
      const user =
        requestedByUser && !ALLOWED_IMPORT_SERVICES.has(requestedByUser)
          ? (await UserUtilities.getUserSnapshot(requestedByUser, ctx)) || ctx.user
          : ctx.user;
      const isSupportUser = UserUtilities.isSupportUser(user);

      const csvFileReadableForEmail = ctx.params.s3UtilsV2.readFileStream(bucket, key);

      const isTravelToggleEnabled = await FeatureTogglesV2.orgHasToggle(
        ctx.user.orgID,
        "web.ui.traveler",
        ctx,
      );
      const isMultiEntityToggleEnabled = await FeatureTogglesV2.orgHasToggle(
        ctx.user.orgID,
        "multiEntity",
        ctx,
      );

      const allowBulkAdminLock = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-bulk-admin-lock-and-one-time-card-enhancements",
      );

      const allowScheduledCardLimits = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-scheduled-card-limits",
      );

      const allowAdvancedMccControls = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-advanced-card-controls-and-templates",
      );

      if (allowScheduledCardLimits) {
        Utils.insertColumnToArr(SINGULAR_COLUMNS, "limitFrequency", "cardLimit");
        Utils.insertColumnToArr(ALL_COLUMNS, "limitFrequency", "cardLimit");
      }

      if (allowBulkAdminLock) {
        Utils.insertColumnToArr(SINGULAR_COLUMNS, "cardLock", "cardLimit");
        Utils.insertColumnToArr(ALL_COLUMNS, "cardLock", "cardLimit");
      }

      if (allowAdvancedMccControls) {
        Utils.insertColumnToArr(SINGULAR_COLUMNS, "templateName", "cardLimit");
        Utils.insertColumnToArr(ALL_COLUMNS, "templateName", "cardLimit");
      }

      let rowCount = 0;
      let rowsWithErrors = 0;

      const usersEmailsForOrg: Set<string> = await ImportUsers.getDataByKey(ctx, "users");
      const usersEmailFromFile = new Set<string>();
      const { allCostCenters, activeCostCenters, duplicatedCostCenters } =
        await ImportUsers.getDataByKey(ctx, "costCenters");

      const duplicatedEmails = new Set<string>();

      const transformHeaders = (headers) => {
        try {
          return ImportUsers.normalizeHeaderCasing(headers);
        } catch (error) {
          ctx.logger.error("Import Users: normalizeHeaderCasing threw an error", { error });
          return headers;
        }
      };

      // Get all users from file
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadableForEmail,
        createWritableToNull(),
        (record) => {
          ImportUsers.preprocessRecord(record);

          // Header validation is performed on the first data row (header row has already been consumed by csv parser)
          if (rowCount === 0) {
            const missingColumns = ImportUsers.checkMissingColumns(Object.keys(record));
            if (missingColumns.length > 0) {
              throw ApiResponse.invalidRequest(
                `File misses required columns: ${missingColumns.join(",")}`,
              );
            }

            const duplicateColumns = ImportUsers.findDuplicateColumns(record);
            if (duplicateColumns.length > 0) {
              throw ApiResponse.invalidRequest(
                `File has duplicate columns which should only be one: ${duplicateColumns.join(
                  ",",
                )}`,
              );
            }

            const invalidColumns = ImportUsers.checkInvalidColumns(
              Object.keys(record),
              isTravelToggleEnabled,
            );
            if (invalidColumns.length > 0) {
              const emptyHeaders = invalidColumns.filter((header) => _.isEmpty(header));
              if (emptyHeaders.length) {
                throw ApiResponse.invalidRequest("File contains empty header");
              }
              throw ApiResponse.invalidRequest(
                `File contains invalid header: ${invalidColumns.join(",")}`,
              );
            }
          }

          //Find duplicated emails
          if (usersEmailFromFile.has(record.emailAddress)) {
            duplicatedEmails.add(record.emailAddress);
          }

          rowCount += 1;

          usersEmailFromFile.add(record.emailAddress);

          return null;
        },
        {
          transformHeaders,
          passThroughAllRecords: true,
        },
      );

      if (rowCount === 0) {
        throw ApiResponse.invalidRequest("File doesn't contain data");
      }

      const usersFromFile = isMultiEntityToggleEnabled
        ? await UserUtilities.getUsersFromFileInOrg(ctx, [...usersEmailFromFile], ctx.user.orgID)
        : [];

      const usersArray = isMultiEntityToggleEnabled
        ? []
        : await UserUtilities.getUsersEmailNotInOrg(
            ctx as any,
            [...usersEmailFromFile],
            ctx.user.orgID,
          );
      const emailsFromOtherOrgs = new Set(usersArray);
      const allUsersForCheck = new Set([...usersEmailFromFile, ...usersEmailsForOrg]);
      let maxCountErr = 1;

      const csvFileReadableForValidation = ctx.params?.s3UtilsV2?.readFileStream(bucket, key);

      const processor = (record) => {
        ImportUsers.preprocessRecord(record);

        const errors = [
          ...(allowBulkAdminLock ? ImportUsers.validateCardLock(record.cardLock) : []),
          ...(allowScheduledCardLimits
            ? ImportUsers.validateLimitFrequency(record.limitFrequency)
            : []),
          ...ImportUsers.validateFirstName(record.firstName),
          ...ImportUsers.validateLastName(record.lastName),
          ...ImportUsers.validateEmail(record.emailAddress, duplicatedEmails),
          ...ImportUsers.validateEmailForAvailabilityInOtherOrgs(
            record.emailAddress,
            emailsFromOtherOrgs,
          ),
          ...ImportUsers.validateDefaultCostCenter(
            record.defaultCostCenter,
            activeCostCenters,
            duplicatedCostCenters,
          ),
          ...ImportUsers.validateCostCenters(
            record.costCenters,
            allCostCenters,
            duplicatedCostCenters,
          ),
          ...ImportUsers.validateCostCenters(
            record.insightsCostCenter,
            allCostCenters,
            duplicatedCostCenters,
          ),
          ...ImportUsers.validateFM(record.FM?.toLowerCase()),
          ...ImportUsers.validateDefaultApproval(record.defaultApprover, allUsersForCheck),
          ...ImportUsers.validateDelegate(record.delegateTo, allUsersForCheck),
          ...ImportUsers.validateAddress(record),
          ...ImportUsers.validateCardLimit(record),
          ...ImportUsers.validatePhone(record.phone),
          ...ImportUsers.validateReimbursementPolicy(record.reimbursementPolicy),
        ];
        if (isMultiEntityToggleEnabled) {
          errors.push(...ImportUsers.validateExistingEmail(record, usersFromFile, isSupportUser));
        }
        if (errors.length > 0) {
          if (errors.length > maxCountErr) maxCountErr = errors.length;
          rowsWithErrors += 1;
          return errors;
        }

        return ["no error"];
      };

      const errorFilePath = `${key.replace(`.${extension}`, "")}.validation-error.csv`;
      const { stream: writingToS3stream, promise } = ctx.params!.s3UtilsV2!.uploadStream(
        bucket,
        errorFilePath,
        "application/csv",
      );

      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileReadableForValidation,
        writingToS3stream,
        processor,
        {
          transformHeaders,
          passThroughAllRecords: true,
        },
      );
      await promise;

      if (rowsWithErrors > 0) {
        const downloadURI = await ImportUsers.addErrorHeaders(ctx, {
          errFileKey: errorFilePath,
          fileName,
          maxCountErr,
          externalBucket,
        });
        ctx.logger.error(
          `Import: downloadURI for file with errors (${rowsWithErrors} rows)`,
          downloadURI,
        );
        return {
          hasError: true,
          downloadURI,
        };
      }

      //Delete error file if no errors
      await ctx.params.s3UtilsV2.deleteFile(bucket, errorFilePath);

      return {
        hasError: false,
        downloadURI: null,
      };
    } catch (err) {
      // @ts-expect-error TS2339
      if (err?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: err });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${err.lines}`);
      }
      ctx.logger.error("Import: failed to verify file", { error: err });
      // @ts-expect-error TS18046
      if (err.statusCode === 200) throw ApiResponse.serverError();
      throw err;
    }
  }

  static normalizeHeaderCasing(headers: string[]): string[] {
    const headerMap = {};
    ALL_COLUMNS.forEach((column) => (headerMap[column.toLowerCase()] = column));

    return headers.map((header) => {
      const headerLowerCased = header.toLowerCase();

      if (headerLowerCased in headerMap) {
        return headerMap[headerLowerCased];
      }

      return header;
    });
  }

  static checkMissingColumns(columns: string[]): string[] {
    return REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  }

  static checkInvalidColumns(columns: string[], withTravelColumn?: boolean): string[] {
    const colsToLowerCase = ALL_COLUMNS.join(",").toLowerCase().split(",");
    if (withTravelColumn) {
      colsToLowerCase.push("traveler", "travelmanager");
    }
    return columns.filter((column) => !colsToLowerCase.includes(column.toLowerCase()));
  }

  static findDuplicateColumns(record: Record<string, unknown>): string[] {
    return REQUIRED_SINGULAR_COLUMNS.filter((column) => {
      return Array.isArray(record[column]);
    });
  }

  static getCardLockStatus(activeCard: ICard, cardLockValue: ExportCardLockStatus) {
    const isCardAvailableForLocking =
      activeCard.statusCode === CardStatus.Open || activeCard.statusCode === CardStatus.Inactive;

    switch (cardLockValue) {
      case ExportCardLockStatus.NotLocked:
        return {
          statusCode:
            activeCard.statusCode === CardStatus.Inactive
              ? activeCard.isActive === false
                ? CardStatus.IssuedInactive
                : CardStatus.Open
              : null,
          isAdminLocked: false,
        };

      case ExportCardLockStatus.Lock:
        return {
          statusCode: isCardAvailableForLocking ? CardStatus.Inactive : null,
          isAdminLocked: false,
        };

      case ExportCardLockStatus.AdminLock:
        return {
          statusCode: CardStatus.Inactive,
          isAdminLocked: true,
        };

      case ExportCardLockStatus.Blank:
        return {
          statusCode: null,
          isAdminLocked: false,
        };
      default:
        return {
          statusCode: null,
          isAdminLocked: false,
        };
    }
  }

  static validateLimitFrequency(limitFrequencyValue): string[] {
    if (!limitFrequencyValue) return [];

    const validFrequencies = [ExportCardLimitFrequency.Never, ExportCardLimitFrequency.Monthly];

    return validFrequencies.includes(limitFrequencyValue.toLocaleLowerCase())
      ? []
      : [
          "The limitFrequency value is invalid. It must be one of the following: never/monthly or left blank.",
        ];
  }

  static validateCardLock(cardLockValue: string) {
    if (!cardLockValue) return [];

    const errors: string[] = [];

    if (!["not locked", "lock", "admin lock"].includes(cardLockValue.toLocaleLowerCase())) {
      errors.push(
        "The cardLock value is invalid. It must be one of the following: not locked/lock/admin lock or left blank.",
      );
    }

    return errors;
  }

  static validateFirstName(firstName: string): string[] {
    const errors: string[] = [];

    if (!firstName) {
      errors.push("User will not be created - Firstname is required field");
    }

    if (ImportUsers.nameContainsForbiddenCharacters(firstName)) {
      errors.push("User will not be created - First Name contains invalid characters");
    }

    if (ImportUsers.nameContainsCharactersWithSymbols(firstName)) {
      errors.push("Please do not use characters with symbols - these are not embossable on cards.");
    }

    if (firstName.length > 15) {
      errors.push("User will not be created - First Name over 15 characters");
    }

    return errors;
  }

  static validateLastName(lastName: string): string[] {
    const errors: string[] = [];

    if (!lastName) {
      errors.push("User will not be created - Lastname is required field");
    }

    if (ImportUsers.nameContainsForbiddenCharacters(lastName)) {
      errors.push("User will not be created - Last Name contains invalid characters");
    }

    if (ImportUsers.nameContainsCharactersWithSymbols(lastName)) {
      errors.push("Please do not use characters with symbols - these are not embossable on cards.");
    }

    if (lastName.length > 20) {
      errors.push("User will not be created - Last Name over 20 characters");
    }

    return errors;
  }

  static nameContainsForbiddenCharacters(name: string): boolean {
    return /[`!@#$%^&*()_+=[\]{};:"\\|,.<>/?~\d]/.test(name);
  }

  static nameContainsCharactersWithSymbols(name: string): boolean {
    return /[\u00C0-\uFFFF]/.test(name);
  }

  static validateExistingEmail(record: IUser, usersFromFile: IUser[], isSupportUser: boolean) {
    const errors: string[] = [];

    const foundUser = usersFromFile.find(
      (item) => item.emailAddress?.toLowerCase() === record?.emailAddress?.toLowerCase(),
    );

    if (foundUser && record?.ID && foundUser.ID !== record.ID) {
      errors.push("Cannot change email to an existing user's email");
    } else if (!foundUser && record?.ID && !isSupportUser) {
      errors.push("User email can only be updated by a support user");
    }

    return errors;
  }

  static validateEmail(emailAddress: string, duplicatedEmails: Set<string>): string[] {
    const errors: string[] = [];

    if (!isValidEmail(emailAddress)) {
      errors.push("User will not be created - invalid email address");
    }

    if (duplicatedEmails.has(emailAddress)) {
      errors.push("User will not be created - email already in use");
    }

    return errors;
  }

  static validateDefaultCostCenter(
    defaultCostCenter: string,
    allCostCenters,
    duplicatedCostCenters?: string[],
  ): string[] {
    const errors: string[] = [];

    if (!defaultCostCenter) {
      errors.push("User will not be created - Missing Default Cost Center");
    }

    if (defaultCostCenter && !(defaultCostCenter in allCostCenters)) {
      errors.push("User will not be created - Invalid Default Cost Center");
    }

    // @ts-expect-error TS18048
    if (duplicatedCostCenters.includes(defaultCostCenter)) {
      errors.push("User will not be created - Duplicate Default Cost Center");
    }

    return errors;
  }

  static validateCostCenters(
    costCenters: string[],
    allCostCenters,
    duplicatedCostCenters?: string[],
  ): string[] {
    const errors: string[] = [];
    costCenters.forEach((costCenter) => {
      const notFoundErr = "Cost Centers names in Center not found";
      if (costCenter !== "*" && !(costCenter in allCostCenters) && !errors.includes(notFoundErr)) {
        errors.push(notFoundErr);
      }

      if (duplicatedCostCenters?.includes(costCenter)) {
        errors.push("Cost Centers names in Center are duplicated");
      }
    });

    return errors;
  }

  static validateFM(FM: CONSTANTS): string[] {
    const errors: string[] = [];
    if (FM?.length && FM !== CONSTANTS.YES && FM !== CONSTANTS.NO) {
      errors.push("FM Value is not valid must be Yes or No");
    }

    return errors;
  }

  static validateReimbursementPolicy(policy: string): string[] {
    const errors: string[] = [];
    const normalizedValue = policy?.toLowerCase() as UserReimbursementPolicies;
    if (
      !!policy &&
      ![UserReimbursementPolicies.Direct, UserReimbursementPolicies.Indirect].includes(
        normalizedValue,
      )
    ) {
      errors.push('reimbursementPolicy must be either blank, "Indirect" or "Direct".');
    }
    return errors;
  }

  static validateDefaultApproval(defaultApprover: string, allUsersForCheck: Set<string>): string[] {
    const errors: string[] = [];
    if (defaultApprover?.length) {
      if (!isValidEmail(defaultApprover)) {
        errors.push("defaultApprover email is not valid");
      } else if (!allUsersForCheck.has(defaultApprover?.toLowerCase())) {
        errors.push("defaultApprover email is missing in the system or in this file.");
      }
    }

    return errors;
  }

  static validateDelegate(delegates: string[], allUsersForCheck: Set<string>): string[] {
    const errors: string[] = [];

    delegates.forEach((delegate) => {
      if (!_.isEmpty(delegate)) {
        if (!isValidEmail(delegate)) {
          errors.push("Delegate User email is not valid");
        } else if (!allUsersForCheck.has(delegate?.toLowerCase())) {
          errors.push(`Delegate email (${delegate}) is missing in the system or in this file.`);
        }
      }
    });

    return errors;
  }

  static validateEmailForAvailabilityInOtherOrgs(
    emailAddress: string,
    emailsFromOtherOrgs: Set<string>,
  ): string[] {
    const errors: string[] = [];
    if (!!emailsFromOtherOrgs.size && emailsFromOtherOrgs.has(emailAddress)) {
      errors.push("Email is existing in another organization.");
    }
    return errors;
  }

  static validateCardLimit({ cardLimit, orderCard }) {
    const errors: string[] = [];
    if (
      !_.isEmpty(orderCard) &&
      !_.includes([CONSTANTS.YES, CONSTANTS.NO], orderCard?.toLowerCase())
    ) {
      errors.push("Card not ordered - orderCard value is not valid must be Yes or No (Y/N)");
    }
    if (
      orderCard?.toLowerCase() === CONSTANTS.YES &&
      (!cardLimit ||
        _.isNaN(_.parseInt(cardLimit)) ||
        Number(cardLimit) > 9999999 ||
        Number(cardLimit) < 1)
    ) {
      errors.push("Card not ordered - cardLimit value is not valid");
    }
    return errors;
  }

  static getCurrentCardLockValue(card: ICard) {
    if (card.statusCode === CardStatus.Inactive) {
      return card?.isAdminLocked ? ExportCardLockStatus.AdminLock : ExportCardLockStatus.Lock;
    }
    if (card.statusCode === CardStatus.Open) {
      return ExportCardLockStatus.NotLocked;
    }
    return ExportCardLockStatus.Blank;
  }

  static getCardLock(record) {
    const cardLockErrors = ImportUsers.validateCardLock(record.cardLock);
    return cardLockErrors.length ? null : record?.cardLock?.toLocaleLowerCase();
  }

  static getFrequency(record) {
    const cardLockErrors = ImportUsers.validateLimitFrequency(record.limitFrequency);
    return cardLockErrors.length ? null : record?.limitFrequency?.toLocaleLowerCase();
  }

  static getTemplateRecord(record) {
    return record.templateName || null;
  }

  static getCardLimit(record) {
    const limitErrors = ImportUsers.validateCardLimit(record);
    return limitErrors.length ? null : Number(record.cardLimit) * 100;
  }

  static shouldProcessCard(cardInfo: {
    cardLimit: number | null;
    cardLock: string;
    isUserHasAvailableCards: boolean;
    limitFrequency: string;
    allowAdvancedMccControls?: boolean;
    allowBulkAdminLock?: boolean;
    allowScheduledCardLimits?: boolean;
    templateName?: string;
  }) {
    const {
      isUserHasAvailableCards,
      cardLimit,
      allowBulkAdminLock,
      cardLock,
      limitFrequency,
      allowScheduledCardLimits,
      allowAdvancedMccControls,
      templateName,
    } = cardInfo;

    return (
      isUserHasAvailableCards &&
      (cardLimit ||
        (allowBulkAdminLock && cardLock) ||
        (allowScheduledCardLimits && limitFrequency) ||
        (allowAdvancedMccControls && templateName))
    );
  }

  static validateAddress({ address1, address2, city, state, zipCode, country }): string[] {
    // Do Not Order Card if Address is invalid
    // All 6 Address fields must Succeed or Fail Together
    const errors: string[] = [];

    const addressValues = { address1, address2, city, state, zipCode, country };
    const appropriateCountries = ["US", "USA", "Canada", "CAN", "United States"];
    for (const [property, value] of Object.entries(addressValues)) {
      if (!value && property !== "address2") {
        errors.push(
          `User will not be created - ${ImportUsers.getPropertyText(property)} is not provided`,
        );
      }
      switch (property) {
        case "address1":
        case "address2": {
          value?.length > 30 &&
            errors.push(
              `User will not be created - ${ImportUsers.getPropertyText(
                property,
              )} has over 30 characters`,
            );
          break;
        }
        case "city": {
          break;
        }
        case "state": {
          const stateRegExp = new RegExp("^[a-zA-Z]{2}$", "g");
          !stateRegExp.test(value) &&
            errors.push("User will not be created - State must be a valid 2 letter code");
          break;
        }
        case "zipCode": {
          const usNames = ["US", "USA", "United States"];
          const isCountryUS = usNames.find(
            (validCountry) => addressValues?.country?.toLowerCase() === validCountry.toLowerCase(),
          );
          const zipCodeRegExp = new RegExp("^[0-9]{5}$", "g");
          if (isCountryUS && !zipCodeRegExp.test(value)) {
            // zipCode (numbers only - no letters if country = US)
            errors.push("User will not be created - Zip Code must be numeric");
          }
          break;
        }
        case "country": {
          const isCountryValid = appropriateCountries.find(
            (validCountry) => value?.toLowerCase() === validCountry.toLowerCase(),
          );
          if (!isCountryValid)
            errors.push(
              '"User will not be created - Country must be US, USA, Canada, CA, United States"',
            );
          break;
        }
        default:
          break;
      }
    }
    return errors;
  }

  private static getPropertyText(prop?: string) {
    if (!prop) return "";
    switch (prop) {
      case "address1":
        return "Address 1";
      case "address2":
        return "Address 2";
      case "zipCode":
        return "Zip Code";
      default:
        return prop.charAt(0).toUpperCase() + prop.slice(1);
    }
  }

  static validatePhone(phone): string[] {
    const errors: string[] = [];
    const pattern = /^[\d|+|(]+[)|\d|\s/|-]*[\d]$/;

    if (!_.isEmpty(phone) && !pattern.test(phone)) {
      errors.push("Phone number provided is not numeric");
    }
    if (phone && phone.replace(/\D/g, "")?.length !== 10) {
      errors.push("Phone must have 10 numbers");
    }
    return errors;
  }

  static getPhone(phone): string {
    return ImportUsers.validatePhone(phone).length ? "" : phone?.replace(/\D/g, "");
  }

  static updateSingle = (item) => `"${item.replace(/"/g, '""')}"`;

  static formatErrors(error): any {
    if (typeof error === "string") return ImportUsers.updateSingle(error);
    if (Array.isArray(error)) return error.map((item) => ImportUsers.updateSingle(item));
    return error;
  }

  static validateUserToImport(
    ctx: IContext,
    {
      record,
      existingUserByEmail,
      userData,
      isMultiEntityEnabled,
      isSupportUser,
      orgID,
    }: ValidateUserToImportInput,
  ): string {
    const isUpdatingUserEmailWithoutPermission =
      isMultiEntityEnabled &&
      !!userData &&
      !isSupportUser &&
      userData.emailAddress?.toLowerCase() !== record?.emailAddress?.toLowerCase();
    const hasUserWithSameEmailInOrg =
      isMultiEntityEnabled &&
      !!existingUserByEmail &&
      (!userData || userData.ID !== existingUserByEmail.ID);
    const hasUserWithSameEmailInOtherOrg =
      !!userData && userData.orgID !== orgID && !isMultiEntityEnabled;
    let error = "";

    if (hasUserWithSameEmailInOrg) {
      error = `The email address is already associated with user ${existingUserByEmail.ID} in your organization.`;
    } else if (hasUserWithSameEmailInOtherOrg) {
      error = "Email is existing in another organization and can't be imported";
    } else if (isUpdatingUserEmailWithoutPermission) {
      error = "User email can only be updated by a support user";
    }

    ctx.logger.verbose("validateUserToImport flags", {
      error,
      flags: {
        hasUserWithSameEmailInOrg,
        hasUserWithSameEmailInOtherOrg,
        isUpdatingUserEmailWithoutPermission,
      },
    });

    return error;
  }

  static async importUsers(
    ctx: IContext,
    { orgID, fileName, externalBucket, range, requestedByUser }: ImportUsersInput,
  ): Promise<TImportUsersResponse> {
    try {
      const bucket = externalBucket || ImportUsers.getBucketName(ctx);
      const extension = ImportUsers.getExtension(fileName);
      const errFileName = `${fileName.replace(`.${extension}`, "")}.error.csv`;
      const user =
        requestedByUser && !ALLOWED_IMPORT_SERVICES.has(requestedByUser)
          ? (await UserUtilities.getUserSnapshot(requestedByUser, ctx)) || ctx.user
          : ctx.user;
      const isSupportUser = UserUtilities.isSupportUser(user);

      if (user.ID !== ctx.user.ID) {
        ctx.user = user;
        const { permissions, constraints } = await UserPermissions.getUsersAccessData(ctx);
        ctx.user.permissions = permissions;
        ctx.user.constraints = constraints;
      }

      const errorFileExists = await ctx.params?.s3UtilsV2?.fileExists(
        bucket,
        externalBucket ? errFileName : `users/${errFileName}`,
      );
      const readFile = errorFileExists ? errFileName : fileName;

      const csvFileReadable = ctx.params?.s3UtilsV2?.readFileStream(
        bucket,
        externalBucket ? readFile : `users/${readFile}`,
      );

      const cards = {};
      const updateTmcUsers: [] = [];
      let rawCount = 0;
      let rawsWithErrors = 0;
      let criticalErrRawCount = 0;
      let headersList = [];
      let maxCountErr = 1;
      const strErrorCounter = {};
      const welcomeEmailsUsersList: IUserWelcomeEmail[] = [];
      const costCentersObject: Record<string, string[]> = {};
      const { activeCostCenters, duplicatedCostCenters } = await ImportUsers.getDataByKey(
        ctx,
        "costCenters",
      );

      const isTravelToggleEnabled = await FeatureTogglesV2.orgHasToggle(
        orgID,
        "web.ui.traveler",
        ctx,
      );
      const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);
      const allowBulkAdminLock = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: ctx.user.ID },
        },
        "release-bulk-admin-lock-and-one-time-card-enhancements",
      );
      const allowScheduledCardLimits = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-scheduled-card-limits",
      );

      const allowAdvancedMccControls = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-advanced-card-controls-and-templates",
      );

      const isSpotnanaBulkDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: ctx.user.ID },
        },
        "release-spotnana-bulk-default-approver",
      );

      const processor = async (record: any, raw: string) => {
        try {
          rawCount += 1;
          if (range && rawCount < range.from && record.error && !record.error?.includes("no error"))
            rawsWithErrors += 1;
          if (!range || (rawCount >= range.from && rawCount < range.to)) {
            ImportUsers.preprocessRecord(record);

            //Search critical errors
            if (_.includes(headersList, "error")) {
              const criticalErr = CRITICAL_ERRORS.filter((err) => _.includes(raw, err));
              if (criticalErr.length) {
                ctx.logger.warn("found critical error", criticalErr);
                rawsWithErrors += 1;
                criticalErrRawCount += 1;
                if (criticalErr.length > maxCountErr) maxCountErr = criticalErr.length;
                strErrorCounter[rawCount] = criticalErr.length;
                return criticalErr;
              }
            }

            const userData = await ImportUsers.fetchUser(ctx, {
              email: record.emailAddress,
              orgID,
              isMultiEntityEnabled,
              userID: record?.ID,
            });

            // fetchUser above will query by email/loginID if record.ID is falsy so this call
            // is redundant in that case. Let's just use the value from above instead.
            const existingUserByEmail = record?.ID
              ? await ImportUsers.fetchUser(ctx, {
                  email: record.emailAddress,
                  orgID,
                  isMultiEntityEnabled,
                })
              : userData;

            const validationError = ImportUsers.validateUserToImport(ctx, {
              record,
              existingUserByEmail,
              userData,
              isMultiEntityEnabled,
              isSupportUser,
              orgID,
            });

            if (validationError) {
              ctx.logger.warn(`Import errors for user ${record.emailAddress}`, validationError);
              rawsWithErrors += 1;
              strErrorCounter[rawCount] = 1;
              //Added critical error, User will not be created
              criticalErrRawCount += 1;
              return [validationError];
            }

            const errors =
              userData === null
                ? await ImportUsers.processNewUserRecord(ctx, {
                    record,
                    activeCostCenters,
                    orgID,
                    duplicatedCostCenters,
                    cards,
                    welcomeEmailsUsers: welcomeEmailsUsersList,
                    costCentersObject,
                    isTravelToggleEnabled,
                    isMultiEntityEnabled,
                    allowBulkAdminLock,
                    allowScheduledCardLimits,
                    allowAdvancedMccControls,
                  })
                : await ImportUsers.processExistingUserRecord(ctx, {
                    record,
                    userData,
                    activeCostCenters,
                    duplicatedCostCenters,
                    orgID,
                    cards,
                    welcomeEmailsUsers: welcomeEmailsUsersList,
                    costCentersObject,
                    updateTmcUsers,
                    isTravelToggleEnabled,
                    allowBulkAdminLock,
                    allowScheduledCardLimits,
                    allowAdvancedMccControls,
                    isSpotnanaBulkDefaultApproverEnabled,
                    isMultiEntityEnabled,
                  });

            if (userData?.archived) {
              errors.push("User re-activated");
            }
            if (errors?.length > 0) {
              rawsWithErrors += 1;
              if (errors.length > maxCountErr) maxCountErr = errors.length;
              strErrorCounter[rawCount] = errors.length;
              return errors;
            }
            return ["no error"];
          }
          if (Array.isArray(record.error)) {
            if (record.error.length > maxCountErr) maxCountErr = record.error.length;
            return ImportUsers.formatErrors(record.error);
          } else {
            return record.error ? [ImportUsers.formatErrors(record.error)] : null;
          }
        } catch (error) {
          ctx.logger.error("Import: failed (Unrecognized error) for the record", { record, error });
          rawsWithErrors += 1;
          return [`Incorrect import for user '${record.emailAddress}': ,${JSON.stringify(error)}`];
        }
      };
      const keyErrFile = externalBucket
        ? `import-${fileName.replace(`.${extension}`, "")}.error.csv`
        : `users/import-${fileName.replace(".csv", "")}.error.csv`;
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }
      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        keyErrFile,
        "application/csv",
      );

      const transformHeaders = (headers) => {
        try {
          // @ts-expect-error TS2322
          headersList = ImportUsers.normalizeHeaderCasing(headers);
          return headersList;
        } catch (error) {
          ctx.logger.error("Import Users: normalizeHeaderCasing threw an error", { error });
          return headers;
        }
      };

      const transformRecord = (record) => {
        const recordCopy = structuredClone(record);

        const addressErrors = ImportUsers.validateAddress(recordCopy);
        if (addressErrors.length) {
          ctx.logger.warn(
            "Import Users: Incorrect address fields, clear all fields",
            addressErrors,
          );
          recordCopy.orderCard = CONSTANTS.NO;
          recordCopy.address1 = "";
          recordCopy.address2 = "";
          recordCopy.city = "";
          recordCopy.state = "";
          recordCopy.zipCode = "";
          recordCopy.country = "";
          return recordCopy;
        }
        return record;
      };

      // @ts-expect-error TS2345
      await startCSVImportToCSVErrorFilePipeline(csvFileReadable, writingToS3stream, processor, {
        passThroughAllRecords: true,
        transformHeaders,
        transformRecord,
        transformRaw: (raw, record) => {
          // Clear previous errors
          if (record.error && !_.isEmpty(record.error)) {
            ctx.logger.verbose("Clear previous error file errors...");
            // Split by commas but ignore commas within double-quotes
            const splitByCommaRegEx = /,(?=(?:(?:[^"]*"){2})*[^"]*$)/;
            const errLength = _.isArray(record.error) ? record.error.length : 1;
            const recordData = raw.split(splitByCommaRegEx);
            recordData.splice(recordData.length - errLength, errLength);

            return recordData.join(",") + "\n";
          }

          return raw;
        },
      });
      await promise;

      if (rawsWithErrors > 0) {
        const downloadURI = await ImportUsers.addErrorHeaders(ctx, {
          errFileKey: keyErrFile,
          fileName,
          maxCountErr,
          externalBucket,
        });
        ctx.logger.error(
          `Import: downloadURI for file with errors (${rawsWithErrors} rows)`,
          downloadURI,
        );
        const result = {
          // delete rows with error
          rowCount: rawCount - rawsWithErrors,
          totalRows: rawCount,
          criticalErrRawCount,
          hasError: true,
          downloadURI,
          cardsData: cards,
          updateTmcUsers,
          costCentersObject,
          welcomeEmailsUsersList,
        };
        return result;
      }

      const result = {
        rowCount: rawCount,
        totalRows: rawCount,
        hasError: false,
        downloadURI: null,
        criticalErrRawCount,
        cardsData: cards,
        updateTmcUsers,
        costCentersObject,
        welcomeEmailsUsersList,
      };
      return result;
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error import users: ", { error: e });
      throw e;
    }
  }

  static async addErrorHeaders(
    ctx: IContext,
    { errFileKey, fileName, maxCountErr, externalBucket }: AddErrorHeadersInput,
  ): Promise<string> {
    try {
      const extension = ImportUsers.getExtension(fileName);
      const name = `${fileName.replace(`.${extension}`, "")}.error.csv`;
      const key = externalBucket ? name : `users/${name}`;
      const bucket = externalBucket || ImportUsers.getBucketName(ctx);

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }
      const csvFileErrReadable = ctx.params.s3UtilsV2.readFileStream(bucket, errFileKey);
      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        key,
        "application/csv",
      );
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileErrReadable,
        writingToS3stream,
        () => null,
        {
          passThroughAllRecords: true,
          transformHeaders: (headers) => {
            try {
              let headersList = ImportUsers.normalizeHeaderCasing(headers);
              //Clear error from headers
              headersList = headersList.filter((header) => !_.includes(header, "error"));
              //Set error into headers
              const errFields = Array.from<string>({
                length: maxCountErr,
              }).fill("error");
              headersList = [...headersList, ...errFields];
              return headersList;
            } catch (error) {
              ctx.logger.error("Import Users: addErrorHeaders threw an error", {
                error,
              });
              return headers;
            }
          },
        },
      );
      await promise;

      // await ctx.params.s3UtilsV2.deleteFile(bucket, errFileKey);
      // @ts-expect-error TS18048
      return ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", key);
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error when add error headers: ", { error: e });
      throw e;
    }
  }

  static async fetchUser(
    ctx: IContext,
    { email, orgID, isMultiEntityEnabled, userID }: FetchUserInput,
  ) {
    try {
      let userData: IUser;
      if (userID) {
        userData = await UserUtilities.getUserByID(userID, ctx);
        return userData;
      } else {
        userData = await UserUtilities.getUserByLoginID(ctx, {
          loginID: email,
          withToggles: false,
          orgID,
          isMultiEntityEnabled,
        });

        return userData;
      }
    } catch (err) {
      if (_.get(err, "statusCode") === 404) {
        return null;
      }
      throw err;
    }
  }

  static preprocessRecord(record) {
    ImportUsers.lowercaseEmailAddress(record);
    ImportUsers.ensureMultiColumnsAreArraysOfNonEmptyStrings(record);
  }

  static lowercaseEmailAddress(record) {
    if (typeof record.emailAddress === "string") {
      record.emailAddress = record.emailAddress?.toLowerCase();
    }
  }

  static lowercaseDelegateEmails(record) {
    record.delegateTo = record.delegateTo.map((item) => item?.toLowerCase());
  }

  static ensureMultiColumnsAreArraysOfNonEmptyStrings(record) {
    MULTI_COLUMNS.forEach((column) => {
      if (Array.isArray(record[column])) {
        record[column] = record[column].filter((item) => item.length > 0);
      } else {
        record[column] = record[column] ? [record[column]] : [];
      }
    });
  }

  static isAddressExist({ address, city, country, postalCode, state }: IAddress): boolean {
    return !!(address && city && country && postalCode && state);
  }

  static async processNewUserRecord(
    ctx: IContext,
    {
      record,
      activeCostCenters,
      orgID,
      duplicatedCostCenters,
      cards,
      welcomeEmailsUsers,
      costCentersObject,
      isTravelToggleEnabled,
      isMultiEntityEnabled,
      allowBulkAdminLock,
      allowScheduledCardLimits,
      allowAdvancedMccControls,
    }: ProcessNewUserRecordInput,
  ): Promise<string[]> {
    try {
      const errors: string[] = [];
      const defaultCostCenterForImport = activeCostCenters[record.defaultCostCenter];
      const costCentersForImport = ImportUsers.getCostCentersForImport(
        activeCostCenters,
        record,
        duplicatedCostCenters,
      );

      if (record.ID) return ["ID column must be empty to create new user"];

      const insightsCostCenter = ImportUsers.getInsightsCostCenter(activeCostCenters, record);
      errors.push(
        ...ImportUsers.validateCostCenters(
          record.costCenters,
          activeCostCenters,
          duplicatedCostCenters,
        ),
        ...ImportUsers.validateFM(record.FM?.toLowerCase()),
      );
      const isUserFM = record.FM?.toLowerCase() === CONSTANTS.YES;
      const userRoles = isUserFM ? [RoleCode.FM, RoleCode.SP] : [RoleCode.SP];
      if (insightsCostCenter.length && !isUserFM) {
        userRoles.push(RoleCode.insightsViewer);
      }
      if (isTravelToggleEnabled) {
        const isTraveler = record.Traveler?.toLowerCase() === CONSTANTS.YES;
        const isTM = record.travelManager?.toLowerCase() === CONSTANTS.YES;
        if (isTraveler) {
          userRoles.push(RoleCode.traveler);
        }
        if (isTM) {
          userRoles.push(RoleCode.TM);
        }
      }

      const firstNameErrors = ImportUsers.validateFirstName(record.firstName).length;
      const lastNameErrors = ImportUsers.validateLastName(record.lastName).length;
      if (firstNameErrors || lastNameErrors) {
        const err = `User ${record.emailAddress} can't be imported - invalid firstname or lastname`;
        ctx.logger.error(err);
        return [err];
      }

      if (!defaultCostCenterForImport) {
        const err = `Default Cost Center for the user ${record.emailAddress} does not exist in the system`;
        ctx.logger.error(err);
        return ["User will not be created - Invalid Default Cost Center"];
      }
      const canSetDefaultCostCenter = UserUtilities.isCostCenterInConstraints(
        ctx,
        defaultCostCenterForImport.ID,
      );
      if (!canSetDefaultCostCenter) {
        const err = `Cannot create user ${record.emailAddress} due to costcenter constraints`;
        ctx.logger.error(err);
        return ["User will not be created - Forbidden Default Cost Center"];
      }

      if (ImportUsers.validatePhone(record.phone).length) {
        errors.push("Could not import phone number. Phone number must be ten digits");
      }
      errors.push(
        ...ImportUsers.formatErrors(
          record.error.filter((item) => item.includes("Address will not be created")),
        ),
      );

      const isUserScreeningTimestampEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
        },
        "release-user-screening-timestamp",
      );

      let userScreenedTimestamp: string | undefined;
      if (isUserScreeningTimestampEnabled) {
        userScreenedTimestamp = new Date().toISOString();
      }

      const newUser: IUser = new UserBase({
        orgID,
        archived: false,
        emailAddress: record.emailAddress,
        emailVerified: !(
          record.welcomeEmail?.toLowerCase() === CONSTANTS.YES && !_.isEmpty(record.emailAddress)
        ),
        employeeID: record.employeeID,
        firstName: record.firstName,
        lastName: record.lastName,
        ID: "UNSET",
        loginID: record.emailAddress,
        phone: ImportUsers.getPhone(record.phone),
        // @ts-expect-error TS2741 address1 is not used but this legacy code seems to work as expected
        billingAddress: {
          address: record.address1 || "",
          address2: record.address2 || "",
          city: record.city || "",
          country: record.country || "",
          postalCode: record.zipCode || "",
          state: record.state || "",
        },
        roles: userRoles,
        costCenters: costCentersForImport,
        defaultCostCenter: defaultCostCenterForImport,
        delegateOf: [], // was not implemented in the original code
        cardOrdering: {
          status: "none",
        },
        createdAt: Time.now(),
        sanctionStatus: SanctionStatus.Null,
        userScreenedTimestamp,
      });

      // Do not require screening for support users or in non-prod environments
      const isSupportUser = UserUtilities.isSupportUser(newUser);
      if (isSupportUser || ctx.env !== "prod") {
        newUser.sanctionStatus = SanctionStatus.Screened;
        newUser.userScreenedTimestamp = undefined;
      }

      const normalizedValue =
        record.reimbursementPolicy?.toLowerCase() as UserReimbursementPolicies;
      if (normalizedValue === UserReimbursementPolicies.Indirect) {
        newUser.reimbursementPolicy = normalizedValue;
      }

      if (insightsCostCenter.length && !isUserFM) {
        _.set(newUser, ["insightsViewerOf", "costCenters"], insightsCostCenter);
      }

      ctx.logger.verbose("Import: add new user data object", newUser);

      const newUserID = new ObjectId().toString();
      const authProviderCreateUserContext = await AuthProviderCreateUserContextFactory.create(ctx, {
        email: record.emailAddress,
        orgID,
        orgUserID: newUserID,
        firstName: record.firstName,
        lastName: record.lastName,
        password: UserUtilities.generateStrongPassword(),
        isMultiEntityEnabled,
      });

      try {
        await authProviderCreateUserContext.createUser();
        newUser.ID = newUserID;
      } catch (error) {
        ctx.logger.error("Import: The user already exists in Auth Proivder:", {
          error,
        });
        return ["The user already exists in Auth Provider."];
      }

      const callerCanIssueCards =
        AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.issue],
        }) && ImportUsers.callerCanManageCards(ctx, defaultCostCenterForImport.ID, "action.issue");

      if (
        record.orderCard?.toLowerCase() === CONSTANTS.YES &&
        // @ts-expect-error TS2345
        ImportUsers.isAddressExist(newUser.billingAddress) &&
        callerCanIssueCards
      ) {
        const cardLimit = ImportUsers.getCardLimit(record);
        const cardLock = ImportUsers.getCardLock(record);
        const limitFrequency = ImportUsers.getFrequency(record);
        const templateName = ImportUsers.getTemplateRecord(record);
        if (cardLimit) {
          cards[newUser.ID] = { cardLimit };
          // @ts-expect-error TS18048
          newUser.cardOrdering.status = "pending";
        } else {
          errors.push("Card not ordered - cardLimit value is not valid");
        }

        if (allowBulkAdminLock && cards[newUser.ID] && cardLock) {
          cards[newUser.ID].cardLock = cardLock;
        }

        if (allowScheduledCardLimits && cards[newUser.ID] && limitFrequency) {
          const cardBehavior: TCardBehavior | null = ImportUsers.getCardBehavior(limitFrequency);
          cards[newUser.ID].limitFrequency = cardBehavior;
        }

        if (allowAdvancedMccControls && cards[newUser.ID] && templateName) {
          const template = await ImportUsers.getCardTemplate(ctx, orgID, templateName);
          if (template) {
            cards[newUser.ID].templateID = template.ID;
          } else {
            errors.push(
              `templateName not found ${templateName}. Please check the available templates`,
            );
          }
        }
      }
      try {
        ctx.logger.verbose("Creating user in database...", newUser);
        await UserUtilities.addCreateUserAndAddCostCenterEvents(ctx, {
          userEventData: structuredClone(newUser),
          isImport: true,
        });

        await UserUtilities.updateUserSnapshot(ctx, newUser);
      } catch (err) {
        await authProviderCreateUserContext.rollback();

        ctx.logger.error("Import: An error occurred while creating a user in the DB:", {
          error: err,
        });

        return ["An error occurred while creating a user in the DB. Please try again."];
      }

      // Send SQS message for sanction screening after successful user creation
      try {
        const sanctionMessage: SanctionScreeningMessage = {
          userID: newUser.ID,
          orgID: newUser.orgID,
          eventType: "incremental_info_requested",
          timestamp: new Date().toISOString(),
        };

        const sqsClient = ctx.params?.SanctionScreeningSQSClient;
        if (sqsClient) {
          await sqsClient.send(sanctionMessage);

          ctx.logger.info("Successfully sent sanction screening message to SQS for new user", {
            userID: newUser.ID,
            orgID: newUser.orgID,
            eventType: "incremental_info_requested",
          });
        } else {
          ctx.logger.error("SanctionScreeningSQSClient not available in context parameters");
        }
      } catch (queueError) {
        ctx.logger.error("Failed to notify sanction screening service via SQS for new user", {
          error: queueError,
          userID: newUser.ID,
          orgID: newUser.orgID,
        });
      }

      //fill users for send welcome email
      if (record.welcomeEmail?.toLowerCase() === CONSTANTS.YES && !_.isEmpty(record.emailAddress)) {
        const welcomeEmailsUser = UserUtilities.getWelcomeEmailToUserBody({
          ...newUser,
          emailStatus: EmailStatus.uncheck,
        } as IUser);
        welcomeEmailsUsers.push(welcomeEmailsUser);
      }
      // fill cost centers for updateCC
      costCentersObject[newUser.ID] = costCentersForImport.map((item) => item.ID);

      return errors;
    } catch (err) {
      ctx.logger.error(`Import: An error when import user ${record.emailAddress}:`, { error: err });
      return [`An error when import user ${record.emailAddress}. Please try again.`];
    }
  }

  private static readonly userAvailableCardStatuses = [
    CardStatus.Open,
    CardStatus.IssuedInactive,
    CardStatus.Inactive,
    CardStatus.FraudBlocked,
  ];

  static async processExistingUserRecord(
    ctx: IContext,
    {
      record,
      userData,
      activeCostCenters,
      duplicatedCostCenters,
      orgID,
      cards,
      welcomeEmailsUsers,
      costCentersObject,
      updateTmcUsers,
      isTravelToggleEnabled,
      allowBulkAdminLock,
      allowScheduledCardLimits,
      allowAdvancedMccControls,
      isSpotnanaBulkDefaultApproverEnabled,
      isMultiEntityEnabled,
    }: ProcessExistingUserRecordInput,
  ): Promise<string[]> {
    try {
      const errors = [...ImportUsers.validateFM(record.FM?.toLowerCase())];
      const isFM =
        userData?.roles?.includes(RoleCode.FM) || record.FM?.toLowerCase() === CONSTANTS.YES;
      let userDataRoles = _.clone(userData.roles);
      const defaultCostCenterForImport = activeCostCenters[record.defaultCostCenter];
      const costCentersForImport = ImportUsers.getCostCentersForImport(
        activeCostCenters,
        record,
        duplicatedCostCenters,
      );

      const insightsCostCenter = isFM
        ? []
        : ImportUsers.getInsightsCostCenter(activeCostCenters, record);
      errors.push(
        ...ImportUsers.validateCostCenters(
          record.costCenters,
          activeCostCenters,
          duplicatedCostCenters,
        ),
      );

      let changes: string[] = [];
      const event: any = {
        orgID,
        loginID: record.emailAddress,
        ID: userData.ID,
      };

      if (userData?.orgID !== orgID) {
        const error = "Can not update user which does not belong to this organization";
        ctx.logger.error(error);
        return [error];
      }

      if (
        record.firstName.length &&
        _.toLower(userData.firstName) !== _.toLower(record.firstName)
      ) {
        const firstNameErrors = ImportUsers.validateFirstName(record.firstName);
        if (firstNameErrors.length) {
          return firstNameErrors;
        }
        changes.push("firstName");
        event.firstName = record.firstName;
      }

      if (record.lastName.length && _.toLower(userData.lastName) !== _.toLower(record.lastName)) {
        const lastNameErrors = ImportUsers.validateLastName(record.lastName);
        if (lastNameErrors.length) {
          return lastNameErrors;
        }
        changes.push("lastName");
        event.lastName = record.lastName;
      }

      const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(
        ctx,
        {
          orgID,
          ID: userData.ID,
          emailAddress: record.emailAddress ?? userData.emailAddress,
        },
      );

      if (
        record?.ID &&
        userData?.emailAddress &&
        record?.emailAddress &&
        record?.emailAddress?.toLowerCase() !== userData?.emailAddress?.toLowerCase()
      ) {
        changes.push("emailAddress");
        event.emailAddress = record.emailAddress;

        await authProviderUserManagement.updateUserEmail({
          email: record.emailAddress,
          orgID,
          orgUserID: userData.ID,
          originalUser: userData,
          firstName: record.firstName ?? userData.firstName,
          lastName: record.lastName ?? userData.lastName,
          isImport: true,
        });
      }

      if (userData.archived) {
        ctx.logger.verbose("Import: reactivate user:", userData);

        await authProviderUserManagement.enableUser({
          email: record.emailAddress ?? userData.emailAddress,
          orgID,
          orgUserID: userData.ID,
        });

        changes.push("archived");
        event.archived = false;
      }

      const employeeID = record?.employeeID ?? "";
      if (_.toLower(employeeID) !== _.toLower(userData.employeeID)) {
        changes.push("employeeID");
        event.employeeID = record.employeeID;
      }

      const tmcChanges: any = {
        ID: userData.ID,
        changes: [],
      };
      if (changes.includes("firstName") || changes.includes("lastName")) {
        if (changes.includes("firstName")) {
          tmcChanges.changes.push("firstName");
          tmcChanges.firstName = record.firstName;
        }

        if (changes.includes("lastName")) {
          tmcChanges.changes.push("lastName");
          tmcChanges.lastName = record.lastName;
        }
      }

      if (
        isSpotnanaBulkDefaultApproverEnabled &&
        !tmcChanges.changes.length &&
        record.defaultApprover
      ) {
        const defaultApproverObj = await ImportUsers.fetchUser(ctx, {
          email: record.defaultApprover,
          orgID,
          isMultiEntityEnabled,
        });

        if (defaultApproverObj && defaultApproverObj.ID !== userData.defaultApprover?.ID) {
          tmcChanges.changes.push("defaultApprover");
          tmcChanges.defaultApprover = record.defaultApprover;
        }
      }

      if (!defaultCostCenterForImport) {
        const err = `Default Cost Center for the user ${record.emailAddress} does not exist in the system`;
        ctx.logger.error(err);
        return ["User will not be created - Invalid Default Cost Center"];
      }

      const canUpdateUser = UserUtilities.isCostCenterInConstraints(
        ctx,
        userData.defaultCostCenterID || userData.defaultCostCenter.ID,
      );
      const canSetDefaultCostCenter = UserUtilities.isCostCenterInConstraints(
        ctx,
        defaultCostCenterForImport.ID,
      );
      if (!canUpdateUser || !canSetDefaultCostCenter) {
        const err = `Cannot update user ${record.emailAddress} due to costcenter constraints`;
        ctx.logger.error(err);
        return ["User will not be created - Forbidden Default Cost Center"];
      }

      if (record.FM?.toLowerCase() === CONSTANTS.YES) {
        userDataRoles = _.union(userDataRoles, [RoleCode.FM]);
      }

      if (isTravelToggleEnabled) {
        if (record.Traveler?.toLowerCase() === CONSTANTS.YES) {
          userDataRoles = _.union(userDataRoles, [RoleCode.traveler]);
        }
        if (record.travelManager?.toLowerCase() === CONSTANTS.YES) {
          userDataRoles = _.union(userDataRoles, [RoleCode.TM]);
          tmcChanges.changes.push("roles");
          tmcChanges.roles = userDataRoles;
        }
        if (record.Traveler?.toLowerCase() === CONSTANTS.NO) {
          _.remove(userDataRoles, (role) => role === RoleCode.traveler);
        }
        if (record.travelManager?.toLowerCase() === CONSTANTS.NO) {
          _.remove(userDataRoles, (role) => role === RoleCode.TM);
          if (userData?.roles?.includes("travelManager")) {
            tmcChanges.changes.push("roles");
            tmcChanges.roles = userDataRoles;
          }
        }
      }

      if (tmcChanges?.changes?.length) {
        updateTmcUsers.push(tmcChanges);
      }

      if (costCentersForImport.length) {
        const costCenterDelta: {
          changed: boolean;
          costCenters: any[];
        } = UserUtilities.determineCostCenterChanges(
          ctx,
          userData.costCenters,
          costCentersForImport,
        );
        if (costCenterDelta.changed) {
          event.costCenters = costCenterDelta.costCenters;
          changes.push("costCenters");
          costCentersObject[userData.ID] = costCentersForImport.map((item) => item.ID);
        }
      }

      if (!_.isEqual(userData?.insightsViewerOf?.costCenters ?? [], insightsCostCenter)) {
        event.insightsViewerOf = {
          ...userData.insightsViewerOf,
          costCenters: insightsCostCenter,
        };
        changes.push("insightsViewerOf");

        if (insightsCostCenter.length && userDataRoles.includes(RoleCode.SP)) {
          userDataRoles = _.union(userDataRoles, [RoleCode.insightsViewer]);
        }
      }

      if (userData.defaultCostCenter.ID != defaultCostCenterForImport.ID) {
        changes.push("defaultCostCenter");
        event.defaultCostCenter = defaultCostCenterForImport;
      }

      if (userData?.phone !== record?.phone) {
        if (ImportUsers.validatePhone(record.phone).length) {
          errors.push("Could not update phone number. Phone number must be ten digits");
        } else {
          changes.push("phone");
          event.phone = ImportUsers.getPhone(record.phone);
        }
      }

      const normalizedValue =
        record.reimbursementPolicy?.toLowerCase() as UserReimbursementPolicies;
      if (
        normalizedValue !== userData.reimbursementPolicy &&
        (normalizedValue === UserReimbursementPolicies.Indirect || !!userData.reimbursementPolicy)
      ) {
        event.reimbursementPolicy = normalizedValue;
        changes.push("reimbursementPolicy");
      }

      errors.push(
        ...ImportUsers.formatErrors(
          record.error.filter((item) => item.includes("Address will not be created")),
        ),
      );
      if (
        record.address1 !== userData.billingAddress?.address ||
        (record.address2 !== userData.billingAddress?.address2 &&
          (!!record.address2 || !!userData.billingAddress?.address2)) ||
        record.city !== userData.billingAddress?.city ||
        record.country !== userData.billingAddress?.country ||
        record.zipCode !== userData.billingAddress?.postalCode ||
        record.state !== userData.billingAddress?.state
      ) {
        changes.push("billingAddress");
        event.billingAddress = {
          ...userData.billingAddress,
          address: record.address1 || "",
          address2: record.address2 || "",
          city: record.city || "",
          country: record.country || "",
          postalCode: record.zipCode || "",
          state: record.state || "",
        };
      }

      const isCardOrdered = record.orderCard?.toLowerCase() === CONSTANTS.YES;
      const callerCanIssueCards =
        AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.issue],
        }) && ImportUsers.callerCanManageCards(ctx, defaultCostCenterForImport.ID, "action.issue");
      const callerCanEditCards =
        AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.edit],
        }) && ImportUsers.callerCanManageCards(ctx, defaultCostCenterForImport.ID, "write");
      const callerCanLockCards =
        AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.lock],
        }) && ImportUsers.callerCanManageCards(ctx, defaultCostCenterForImport.ID, "action.lock");
      const callerCanSetCardLimit =
        AccessChecker.callerHasAccess(ctx.user, {
          roles: [RoleCode.FM],
          permissions: [Permissions.cards.action.limits],
        }) && ImportUsers.callerCanManageCards(ctx, defaultCostCenterForImport.ID, "action.limits");

      if (ImportUsers.isAddressExist(event.billingAddress ?? userData.billingAddress)) {
        if (userData.cards?.length) {
          try {
            let cardsInfo: ICard[] = [];
            ctx.logger.verbose("Getting cards info", userData.cards);
            await UserUtilities.forEachBatch(
              userData.cards,
              async (items) => {
                const request = Utils.getLambdaServiceRequest(
                  "cards",
                  3,
                  0,
                  "GET",
                  "/v3.0/private",
                  ctx,
                );
                request.queryParams = {
                  cardids: items.join(","),
                  orgid: orgID,
                };
                const cardsResponse = await request.send();
                ctx.logger.verbose("Received card info", cardsResponse?.items);
                cardsInfo = [...cardsInfo, ...(cardsResponse?.items ?? [])];
              },
              25,
            );

            const userAvailableCards = cardsInfo.filter((card) => {
              const { cardFormat, statusCode } = card;
              return (
                String(cardFormat) !== "virtual" &&
                this.userAvailableCardStatuses.includes(statusCode as CardStatus)
              );
            });

            if (
              userAvailableCards?.length &&
              changes.includes("billingAddress") &&
              callerCanEditCards
            ) {
              const canonical = ImportUsers.getCanonicalAddress(event.billingAddress);

              for (const availableCard of userAvailableCards) {
                const request = Utils.getLambdaServiceRequest(
                  "cards",
                  3,
                  0,
                  "PUT",
                  "/v3.0/{cardID}/profile",
                  ctx,
                );
                request.pathParams = { cardID: availableCard.ID };
                request.queryParams = {
                  orgid: orgID,
                  skipaddress: "true",
                };
                request.body = {
                  billingAddress: canonical,
                  firstName: changes.includes("firstName") ? record.firstName : userData.firstName,
                  lastName: changes.includes("lastName") ? record.lastName : userData.lastName,
                };
                await request.send();
              }
            }

            // TODO create POST endpoint for getting cards data
            const isUserHasAvailableCards = userAvailableCards.length > 0;
            const cardLimit = ImportUsers.getCardLimit(record);
            const cardLock = ImportUsers.getCardLock(record);
            const limitFrequency = ImportUsers.getFrequency(record);
            const templateName = ImportUsers.getTemplateRecord(record);

            if (!isUserHasAvailableCards && isCardOrdered && callerCanIssueCards) {
              if (cardLimit) {
                cards[userData.ID] = cardLimit;
                changes.push("cardOrdering");
                event.cardOrdering = { status: "pending" };
              } else {
                errors.push("Card not ordered - cardLimit value is not valid");
              }
            } else if (isUserHasAvailableCards && isCardOrdered) {
              errors.push(
                '"Order card limit reached - Card was not ordered. ' +
                  'To issue multiple cards for one user, please do so directly from the application"',
              );
            } else if (
              ImportUsers.shouldProcessCard({
                isUserHasAvailableCards,
                cardLimit,
                allowBulkAdminLock,
                allowScheduledCardLimits,
                allowAdvancedMccControls,
                cardLock,
                limitFrequency,
                templateName,
              })
            ) {
              const availableLockCard = userAvailableCards.find(
                ({ statusCode }) =>
                  statusCode === CardStatus.Open ||
                  statusCode === CardStatus.IssuedInactive ||
                  statusCode === CardStatus.Inactive,
              );

              if (
                allowBulkAdminLock &&
                availableLockCard &&
                cardLock &&
                ImportUsers.getCurrentCardLockValue(availableLockCard) !==
                  cardLock.toLocaleLowerCase()
              ) {
                if (ctx.user.loginID === "jobs-service@centerid.com") {
                  ctx.user.roles = [RoleCode.FM];
                }
                const { statusCode, isAdminLocked } = ImportUsers.getCardLockStatus(
                  availableLockCard,
                  cardLock,
                );
                if (statusCode && callerCanLockCards) {
                  const request = Utils.getLambdaServiceRequest(
                    "cards",
                    3,
                    0,
                    "PUT",
                    "/v3.0/{cardID}/status",
                    ctx,
                  );
                  request.pathParams = {
                    cardID: availableLockCard.ID,
                  };
                  request.queryParams.orgID = orgID;
                  request.body = {
                    statusCode,
                    isAdminLocked,
                  };
                  await request.send();
                }
              }

              const activeCard = userAvailableCards.find(
                ({ statusCode }) =>
                  statusCode === CardStatus.Open || statusCode === CardStatus.IssuedInactive,
              );

              /* use locked for setting limit if we don`t have active cards */
              const firstActiveCard =
                availableLockCard && !activeCard ? availableLockCard : activeCard;

              /* The template's limit takes precedence, and the cardLimit/limitFrequency value is ignored */
              let allowLimitAndFrequencyUpdate = true;

              if (
                templateName &&
                allowAdvancedMccControls &&
                firstActiveCard &&
                callerCanEditCards
              ) {
                if (ctx.user.loginID === "jobs-service@centerid.com") {
                  ctx.user.roles = [RoleCode.CR];
                }
                const templates = await getCardTemplatesByOrgIDAndName({
                  ctx,
                  orgID,
                  limit: 25,
                  prefix: templateName,
                });

                const template = templates?.body?.items?.find(
                  (item) =>
                    item?.name?.toLocaleLowerCase().trim() ===
                    templateName.toLocaleLowerCase().trim(),
                );

                if (template) {
                  if (template.ID === firstActiveCard.templateID) {
                    ctx.logger.verbose("Skipping template update because template didn`t change");
                  } else {
                    if (ctx.user.loginID === "jobs-service@centerid.com") {
                      ctx.user.roles = [RoleCode.FM];
                    }
                    const request = Utils.getLambdaServiceRequest(
                      "cards",
                      3,
                      0,
                      "PUT",
                      "/v3.0/{cardID}/template",
                      ctx,
                    );
                    request.pathParams = {
                      cardID: firstActiveCard.ID,
                    };
                    request.queryParams.orgid = orgID;
                    request.body = {
                      templateID: template.ID,
                    };
                    await request.send();

                    /* The template's limit takes precedence, and the cardLimit/limitFrequency value is ignored */
                    allowLimitAndFrequencyUpdate = false;
                  }
                } else {
                  errors.push(
                    `templateName not found ${templateName}. Please check the available templates`,
                  );
                }
              }
              if (
                firstActiveCard &&
                cardLimit &&
                firstActiveCard.limit !== cardLimit &&
                allowLimitAndFrequencyUpdate &&
                callerCanSetCardLimit
              ) {
                if (ctx.user.loginID === "jobs-service@centerid.com") {
                  ctx.user.roles = [RoleCode.FM];
                }
                const request = Utils.getLambdaServiceRequest(
                  "cards",
                  3,
                  0,
                  "PUT",
                  "/v3.0/{cardID}/limit",
                  ctx,
                );
                request.pathParams = {
                  cardID: firstActiveCard.ID,
                };
                request.queryParams.orgid = orgID;
                request.body = {
                  limit: cardLimit,
                  changeMethod: "bulk import",
                };
                await request.send();
              }

              if (
                limitFrequency &&
                allowScheduledCardLimits &&
                firstActiveCard &&
                allowLimitAndFrequencyUpdate &&
                callerCanSetCardLimit
              ) {
                if (ctx.user.loginID === "jobs-service@centerid.com") {
                  ctx.user.roles = [RoleCode.FM];
                }

                const cardBehavior: TCardBehavior | null =
                  ImportUsers.getCardBehavior(limitFrequency);

                if (
                  cardBehavior &&
                  firstActiveCard.cardBehavior !== CardBehavior.singleTransaction &&
                  firstActiveCard.cardBehavior !== cardBehavior
                ) {
                  if (ctx.user.loginID === "jobs-service@centerid.com") {
                    ctx.user.roles = [RoleCode.FM];
                  }
                  await Card.updateCardBehavior(ctx, {
                    cardID: firstActiveCard.ID,
                    orgID,
                    cardBehavior,
                  });
                }
              }
            }
          } catch (e) {
            ctx.logger.error("Failed getting cards info", { error: e });
            return [
              `An error occurred while getting card info for ${userData.emailAddress}. Please try again.`,
            ];
          }
        } else if (isCardOrdered && callerCanIssueCards) {
          const cardLimit = ImportUsers.getCardLimit(record);
          const cardLock = ImportUsers.getCardLock(record);
          const limitFrequency = ImportUsers.getFrequency(record);
          const templateName = ImportUsers.getTemplateRecord(record);
          if (cardLimit) {
            cards[userData.ID] = { cardLimit };
            changes.push("cardOrdering");
            event.cardOrdering = { status: "pending" };
          } else {
            errors.push("Card not ordered - cardLimit value is not valid");
          }

          if (allowBulkAdminLock && cards[userData.ID] && cardLock) {
            cards[userData.ID].cardLock = cardLock;
          }
          if (allowScheduledCardLimits && cards[userData.ID] && limitFrequency) {
            const cardBehavior: TCardBehavior | null = ImportUsers.getCardBehavior(limitFrequency);

            cards[userData.ID].limitFrequency = cardBehavior;
          }
          if (allowAdvancedMccControls && cards[userData.ID] && templateName) {
            const template = await ImportUsers.getCardTemplate(ctx, orgID, templateName);
            if (template) {
              cards[userData.ID].templateID = template.ID;
            } else {
              errors.push(
                `templateName not found ${templateName}. Please check the available templates`,
              );
            }
          }
        }
      }

      if (!_.isEqual(userDataRoles.sort(), userData.roles.sort())) {
        changes = _.union(changes, ["roles"]);
        event.roles = userDataRoles;
      }

      if (changes.length) {
        event.changes = changes;
        event.integrationInfo = userData?.integrationInfo;
        ctx.logger.verbose("Import: update existing user - event:", event);
        const updateEvent = await UserUtilities.addUserEvent(ctx, {
          param: event,
          eventType: "update",
          skipEvent: true,
        });

        await Snapshotter.handleEvent(updateEvent, ctx);
      }

      if (changes.includes("firstName") || changes.includes("lastName")) {
        await authProviderUserManagement.updateUserName({
          email: event.loginID,
          firstName: event.firstName ?? userData.firstName,
          lastName: event.lastName ?? userData.lastName,
        });
      }

      //fill users for send welcome email
      if (record.welcomeEmail?.toLowerCase() === CONSTANTS.YES && !_.isEmpty(record.emailAddress)) {
        const welcomeEmailsUser = UserUtilities.getWelcomeEmailToUserBody({
          ...userData,
          loginID: record.emailAddress,
          firstName: record.firstName,
          emailAddress: record.emailAddress,
        });
        welcomeEmailsUsers.push(welcomeEmailsUser);
      }
      return errors;
    } catch (err) {
      ctx.logger.error(`Import: An error when update existing user ${record.emailAddress}:`, {
        error: err,
      });
      return [`An error when update existing user ${record.emailAddress}. Please try again.`];
    }
  }

  static getCardBehavior(
    limitFrequency: (typeof ExportCardLimitFrequency)[keyof typeof ExportCardLimitFrequency],
  ): TCardBehavior | null {
    switch (limitFrequency) {
      case ExportCardLimitFrequency.Monthly:
        return CardBehavior.standard;
      case ExportCardLimitFrequency.Never:
        return CardBehavior.neverReset;
      default:
        return null;
    }
  }

  static getCanonicalAddress(input: IAddress): IAddress {
    let address1 = " ";
    let address2 = " ";
    const address3 = " ";

    if (input.address || input.address1) {
      address1 = input.address || input.address1;
    }
    if (input.address2) {
      address2 = input?.address2;
    }

    const canonical: IAddress = {
      address1,
      address2,
      address3,
      city: input.city,
      state: input.state,
      country: input.country,
      postalCode: input.postalCode,
    };

    return canonical;
  }

  static async getCardTemplate(
    ctx: IContext,
    orgID: string,
    templateName: string,
  ): Promise<CardTemplate | undefined> {
    if (ctx.user.loginID === "jobs-service@centerid.com") {
      ctx.user.roles = [RoleCode.CR];
    }
    const templates = await getCardTemplatesByOrgIDAndName({
      ctx,
      orgID,
      limit: 25,
      prefix: templateName,
    });

    const template = templates?.body?.items?.find(
      (item) => item?.name?.toLocaleLowerCase().trim() === templateName.toLocaleLowerCase().trim(),
    );
    return template;
  }

  static async processDelegate(
    ctx: IContext,
    record,
    { userData, users, orgID, isMultiEntityEnabled },
  ): Promise<string[]> {
    try {
      const changes: string[] = [];
      const errors: string[] = [];
      const event: Record<string, unknown> = {
        orgID,
        loginID: record.emailAddress,
        ID: userData?.ID,
      };

      if (record?.delegateTo?.length) {
        const delegateOf = ImportUsers.getDelegateEventData(users, record);
        if (delegateOf.length) {
          event.delegateOf = delegateOf;

          if (!userData?.roles?.includes(RoleCode.expenseDelegate)) {
            changes.push("roles");
            event.roles = [...(userData?.roles ?? []), RoleCode.expenseDelegate];
          }

          changes.push("delegateOf");
        }
        errors.length = record.delegateTo.length - delegateOf.length;
        errors.fill("Delegate User email is not valid");
      } else {
        if (userData?.roles?.includes(RoleCode.expenseDelegate)) {
          changes.push("roles");
          event.roles = _.without(userData?.roles, RoleCode.expenseDelegate);
        }
        if (userData?.delegateOf?.length) {
          changes.push("delegateOf");
          event.delegateOf = [];
        }
      }

      if (changes.length) {
        event.changes = changes;
        ctx.logger.verbose("Import: update existing user - event:", event);
        const delegateEvent = {
          entityType: "user",
          alias: ctx.alias || "stable",
          eventType: "update",
          data: event,
          orgID,
          loginID: record.emailAddress,
          ID: userData?.ID,
          skip: true,
        } as unknown as IDBEventItem;

        await UserUtilities.projectAndPersistSnapshot(ctx, {
          event: delegateEvent,
          userDBRecord: userData,
          isMultiEntityEnabled,
        });
      }

      return errors;
    } catch (err) {
      ctx.logger.error(`Import: An error when add delegate to user ${record.emailAddress}:`, {
        error: err,
      });
      return [`An error when add delegate to user ${record.emailAddress}. Please try again.`];
    }
  }

  // get all CC from cash-injector
  static async getDataByKey(ctx: IContext, key: string): Promise<any> {
    enum Service {
      CostCenters = "costCenters",
      Users = "users",
    }

    const keyConfig = {
      costCenters: {
        service: Service.CostCenters,
        properties: ["ID", "name", "archived", "parentID"],
      },
      users: {
        service: Service.Users,
        properties: ["emailAddress", "orgID"],
      },
    };
    ctx.logger.verbose(`Getting ${key} for import users`);
    const data = await extract(
      keyConfig[key].service,
      keyConfig[key].properties,
      ctx.user.orgID,
      null,
      ctx,
    );
    if (key === "costCenters") {
      ctx.logger.verbose("all cost centers:", data);
      const findDuplicates = (values, prop) => {
        const valueArr = values.filter((item) => !item.archived).map((item) => item[prop]);
        const duplicates = [];
        valueArr.forEach((item, idx) => {
          const value = valueArr.find((val, index) => item === val && index !== idx);
          // @ts-expect-error TS2345
          if (value && !duplicates.includes(item)) duplicates.push(item);
        });
        return duplicates;
      };
      const duplicatedCostCenters = findDuplicates(data, "name");
      const allCostCenters = data.reduce(
        (acc, item) => ({
          ...acc,
          [item.name.trim()]: { name: item.name.trim(), ID: item.ID },
        }),
        {},
      );
      const activeCostCenters = data
        .filter((costCenter) => !costCenter.archived)
        .reduce(
          (acc, item) => ({
            ...acc,
            [item.name.trim()]: { name: item.name.trim(), ID: item.ID },
          }),
          {},
        );
      return { allCostCenters, activeCostCenters, duplicatedCostCenters };
    } else {
      const usersEmails = new Set();
      data.forEach((item) => usersEmails.add(item?.emailAddress?.toLowerCase()));
      return usersEmails;
    }
  }

  static getCostCentersForImport(
    allCostCenters: any[],
    record,
    duplicatedCostCenters?: string[],
  ): { ID: string; name: string }[] {
    const costCentersNames = [...record.costCenters, record.defaultCostCenter];

    return ImportUsers.mapCostCentersNamesToObjects(
      costCentersNames,
      allCostCenters,
      duplicatedCostCenters,
    );
  }

  static getInsightsCostCenter(allCostCenters: any[], record): { ID: string; name: string }[] {
    return ImportUsers.mapCostCentersNamesToObjects(record.insightsCostCenter, allCostCenters);
  }

  static mapCostCentersNamesToObjects(
    costCenters: string[],
    allCostCenters: any[],
    duplicatedCostCenters?: string[],
  ): { ID: string; name: string }[] {
    const costCentersSet = new Set<any>();

    for (const item of costCenters) {
      if (item === "*") {
        return Object.values(allCostCenters);
      }

      if (item in allCostCenters && !duplicatedCostCenters?.includes(item))
        costCentersSet.add(allCostCenters[item]);
    }

    return [...costCentersSet];
  }

  static getDelegateEventData(users, record) {
    const result: IUserReference[] = [];
    record.delegateTo.forEach((delegate) => {
      const item = UserAdapter.transformUser(users[delegate]);
      result.push({
        firstName: item.firstName,
        lastName: item.lastName,
        ID: item.ID,
      });
    });
    return result;
  }

  static getExtension(str: string): string {
    // @ts-expect-error TS2322
    return str.split(".").pop();
  }

  // need move to import
  static createWritableToNull() {
    return new Writable({
      write(chunk, encoding, callback) {
        callback();
      },
    });
  }

  static async importDelegates(
    ctx: IContext,
    { orgID, fileName, externalBucket, range }: ImportDelegatesInput,
  ) {
    try {
      const bucket = externalBucket || ImportUsers.getBucketName(ctx);
      const extension = ImportUsers.getExtension(fileName);
      const errFileName = `${fileName.replace(`.${extension}`, "")}.error.csv`;
      const errorFileExists = await ctx.params?.s3UtilsV2?.fileExists(
        bucket,
        externalBucket ? errFileName : `users/${errFileName}`,
      );
      const readFile = errorFileExists ? errFileName : fileName;
      const usersObj = (await UserUtilities.getUsersByOrgID(ctx, {
        orgID,
        includeArchived: true,
        returnObject: true,
      })) as Record<string, IUserWithData>;

      const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);

      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const csvFileDelegateReadable = ctx.params.s3UtilsV2.readFileStream(
        bucket,
        externalBucket ? readFile : `users/${readFile}`,
      );

      if (!csvFileDelegateReadable) {
        throw new Error("csvFileDelegateReadable is required for importDelegates");
      }

      let rawsWithErrors = 0;
      let maxCountErr = 1;
      const strErrorCounter = {};
      let delegateRowCount = 0;
      const keyErrFile = externalBucket ? `delegate-${readFile}` : `users/delegate-${readFile}`;
      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        keyErrFile,
        "application/csv",
      );

      await startCSVImportToCSVErrorFilePipeline(
        csvFileDelegateReadable,
        writingToS3stream,
        async (record) => {
          delegateRowCount++;
          if (!range || (delegateRowCount >= range.from && delegateRowCount < range.to)) {
            let recordErrCount = 0;
            if (record?.error && !_.includes(record.error, "no error")) {
              strErrorCounter[delegateRowCount];
              recordErrCount = _.isArray(record?.error) ? record.error.length : 1;
            }
            const existErr = !_.isEqual(recordErrCount, 0);
            if (_.isEmpty(record?.emailAddress)) {
              if (!existErr) rawsWithErrors += 1;
              if (maxCountErr < recordErrCount + 1) maxCountErr = recordErrCount + 1;
              const error = "The delegate could not be added. Record contain empty email address";
              ctx.logger.error(error);
              return [error];
            }

            try {
              ImportUsers.preprocessRecord(record);
              ImportUsers.lowercaseDelegateEmails(record);

              const userObj = usersObj[record.emailAddress];
              const userData = userObj && UserAdapter.transformUser(userObj);
              const errors: string[] = [];
              if (userData && userData?.orgID !== orgID) {
                const error = "Email is existing in another organization and can't be imported";
                ctx.logger.warn(`Import delegate errors for user ${record.emailAddress}`, error);
                if (!existErr) rawsWithErrors += 1;
                if (maxCountErr < recordErrCount + 1) maxCountErr = recordErrCount + 1;
                ctx.logger.error("Email is existing in another organization:");
                return [error];
              }
              if (userData) {
                const processingErrors = await ImportUsers.processDelegate(ctx, record, {
                  userData,
                  users: usersObj,
                  orgID,
                  isMultiEntityEnabled,
                });
                errors.push(...processingErrors);
              } else {
                ctx.logger.error(
                  "The delegate could not be added. The user was not found in the system",
                );
                errors.push(
                  "The delegate could not be added. The user was not found in the system.",
                );
              }
              if (errors?.length > 0) {
                if (maxCountErr < errors.length + recordErrCount) {
                  maxCountErr = errors.length + recordErrCount;
                }
                strErrorCounter[delegateRowCount] = errors.length;
                if (!existErr) rawsWithErrors += 1;
                return errors;
              }
              if (maxCountErr < recordErrCount) maxCountErr = recordErrCount;
              return existErr ? null : ["no error"];
            } catch (error) {
              ctx.logger.error("Import: failed (Unrecognized error) for the record", record, {
                error,
              });
              if (!existErr) rawsWithErrors += 1;
              if (maxCountErr < recordErrCount + 1) maxCountErr = recordErrCount + 1;
              return [`Incorrect import delegate for user ${record?.emailAddress}`];
            }
          }
          if (Array.isArray(record.error)) {
            if (record.error.length > maxCountErr) maxCountErr = record.error.length;
            return ImportUsers.formatErrors(record.error);
          } else {
            return record.error ? [ImportUsers.formatErrors(record.error)] : null;
          }
        },
        {
          passThroughAllRecords: true,
          transformHeaders: (headers) => {
            try {
              return ImportUsers.normalizeHeaderCasing(headers);
            } catch (error) {
              ctx.logger.error("Import Users: normalizeHeaderCasing threw an error", { error });
              return headers;
            }
          },
          transformRaw: (raw) => {
            //Delete "no error" column
            const recordData = raw.split(",");
            const index = recordData.findIndex((item) => _.isEqual(item.trim(), "no error"));
            if (index > -1) {
              recordData.splice(index, 1);

              return recordData.join(",") + "\n";
            }
            return raw;
          },
        },
      );
      await promise;

      if (rawsWithErrors > 0) {
        const downloadURI = await ImportUsers.addErrorHeaders(ctx, {
          errFileKey: keyErrFile,
          fileName,
          maxCountErr,
          externalBucket,
        });
        ctx.logger.error(
          `Import: downloadURI for file with errors (${rawsWithErrors} rows)`,
          downloadURI,
        );
        return {
          // delete rows with error
          rowCount: delegateRowCount - rawsWithErrors,
          totalRows: delegateRowCount,
          hasError: true,
          downloadURI,
        };
      }

      return {
        rowCount: delegateRowCount,
        totalRows: delegateRowCount,
        hasError: false,
        downloadURI: null,
      };
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error import delegates file: ", { error: e });
      throw e;
    }
  }

  static callerCanManageCards(ctx: IContext, defaultCostCenterID: string, action: string) {
    const constraints = Constraints.getConstraintsData(ctx, "Cards", action);
    if (!constraints) {
      return true;
    }

    return Constraints.isItemActionPermitted(constraints, {
      defaultCostCenterID,
    });
  }
}
