import _ from "lodash";

import { Organizations, type IExpense } from "@core/center-sdk";
import { Utils as UtilsCommon, type IContext, type IUser } from "@core/common";

import { ReceiptRecordStatus, Receipts, type IReceiptRecord } from "../data-access/Receipts";
import PushNotifications from "../PushNotifications";
import Utils from "../Utils";
import Job from "./Job";

const MERCHANT_MATCH_SCORE = 0.5;

export type INotification = {
  body: string;
  expenseID: string;
  orgID: string;
  subjectCode: string;
  title: string;
  userID: string;
};
export default class ReceiptMatcher extends Job {
  static getBusinessPurposeFromReceiptMeta(record: IReceiptRecord): string | null {
    //Email Importer sends a JSON object, so we'll check the businessPurpose field first.
    let businessPurpose = record.receiptMeta?.businessPurpose;
    if (_.isString(businessPurpose) && businessPurpose.length !== 0) return businessPurpose;

    //If no business purpose property was provided, then check for text in the receiptMeta property.
    //The mobile app can send raw text, so we can check for the business purpose there.
    businessPurpose = record.receiptMeta;
    if (_.isString(businessPurpose) && businessPurpose.length !== 0) return businessPurpose;

    return null;
  }

  async addMetadataToExpense(
    expense: IExpense,
    record: IReceiptRecord,
    ctx: IContext,
  ): Promise<void> {
    const request = UtilsCommon.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "PUT",
      "/v3.0/{expenseID}",
      ctx,
    );
    request.pathParams = { expenseID: expense.ID };
    request.body = {
      hasReceipts: true,
    };
    //Only update the purpose if it hasn't already been set on the expense.
    if (!expense.purpose) {
      const businessPurpose = ReceiptMatcher.getBusinessPurposeFromReceiptMeta(record);
      //If we found a business purpose, then set it on the expense.
      if (businessPurpose) _.set(request, "body.purpose", businessPurpose);
    }
    try {
      await request.send();
    } catch (error) {
      ctx.logger.error("Failed to add metadata to expense", error);
      throw error;
    }
  }

  async attachReceipt(expense: IExpense, record: IReceiptRecord, ctx: IContext) {
    const uriBucketInfo = Utils.parseURI(record.imageURI);
    if (!uriBucketInfo.Bucket) {
      ctx.logger.info("Bucket hasn't found. Nothing to do");
      return;
    }

    const destKey = Utils.getFileDestKey({
      key: uriBucketInfo.Key,
      expenseID: expense.ID,
      userID: record.userID,
      orgID: record.orgID,
    });

    const receiptExists = await ctx.params?.s3UtilsV2?.fileExists(uriBucketInfo.Bucket, destKey);
    const originalFormat = record.receiptMeta?.originalFormat;

    if (receiptExists) {
      ctx.logger.info("Receipt image has already been attached. Nothing to do.");
      return;
    }

    ctx.logger.info("Attaching receipt to expense...", {
      from: uriBucketInfo.Key,
      to: destKey,
    });

    const newMetadata: any = { receiptid: record.ID, status: record.status };

    if (originalFormat) {
      newMetadata.originalformat = originalFormat;
    }

    await Utils.renameS3Object({
      bucket: uriBucketInfo.Bucket,
      fromKey: uriBucketInfo.Key,
      toKey: destKey,
      metadata: newMetadata,
      ctx,
    });

    ctx.logger.info("Receipt attached successfully.");
  }

  /**
   * more flexible amount find
   * still fails for sub amounts:
   * @param amount - numeric amount we seek
   * @param rawData - string containing raw ocr data to inspect
   * @returns matching variant if found - null if not
   */
  static amountFoundInOCRData(amount: number, rawData: string): string | null {
    const amountInDollars = Utils.penniesToDollars(amount);
    // CV3-23610 attempt localized and non-localized compare for receipts
    // - n,nnn.dd
    // - nnnn.dd
    // - nnnn,dd
    let variants = [amountInDollars];
    const simplifiedAmountInDollars = amountInDollars.replace(new RegExp(",", "g"), "");
    variants.push(simplifiedAmountInDollars, simplifiedAmountInDollars.replace(".", ","));
    variants = _.uniq(variants);
    let matchedAmountVariant: string | null = null;
    do {
      const variant = variants.pop();
      const hasAmount = _.includes(rawData, variant);
      if (hasAmount && variant) matchedAmountVariant = variant;
    } while (variants.length && !matchedAmountVariant);

    return matchedAmountVariant;
  }

  findMatchingExpense(
    expenses: IExpense[],
    parsedReceiptData,
    ctx: IContext,
  ): { reason: string; expense?: IExpense } {
    //If there is no parsed data, we don't have anything to match against.
    if (_.get(parsedReceiptData, "rawData", null) === null) {
      return {
        reason: "Image doesn't have parsable receipt data. It may not be a receipt.",
      };
    }

    //Convert the raw data to a string so we can search it later.
    const rawData = JSON.stringify(parsedReceiptData);

    //Get all expenses that don't have a receipt attached yet.
    let possibleMatches: IExpense[] = _.filter(expenses, (expense: IExpense) => {
      const hasReceipt = (expense.hasReceipts ?? false) as boolean;
      if (hasReceipt) {
        ctx.logger.info(`Expense ${expense.ID} already has a receipt attached.`);
        return false;
      } else {
        return true;
      }
    });
    if (possibleMatches.length === 0) {
      return {
        reason: "All pending expenses have receipts attached already.",
      };
    }

    //Get all of the expenses where the amount can be found on the receipt.
    possibleMatches = _.filter(possibleMatches, (expense: IExpense) => {
      const expenseAmount = expense.amount;
      const amountInDollars = ReceiptMatcher.amountFoundInOCRData(expenseAmount, rawData);
      if (amountInDollars) {
        ctx.logger.info(
          `Amount ${amountInDollars} for expense ${expense.ID} was found in parsed receipt data.`,
        );
        return true;
      } else {
        ctx.logger.info(
          `Amount ${amountInDollars} for expense ${expense.ID} was not found in parsed receipt data.`,
          {
            ID: expense.ID,
            amountInDollars,
            expenseDateTime: expense.dateTime,
            merchantName: expense.merchant?.name,
            status: expense.status,
          },
        );
        return false;
      }
    });
    if (possibleMatches.length === 0) {
      return {
        reason: "No expense has an amount that was found in the receipt data.",
      };
    }
    if (possibleMatches.length === 1) {
      // continue matching to avoid false positives when expense amount found somewhere in receipt data,
      // it might not be total, but the price of line item
      ctx.logger.info(
        "Only one expense has an amount found in the receipt data, verifying whether merchants also match",
      );
    }

    // Checking whether expenses have it's merchant name in the parsed receipt data.
    ctx.logger.info(`${possibleMatches.length} expenses have amounts found in the receipt data.`);
    const possibleMatchesMerchant: IExpense[] = _.filter(possibleMatches, (expense) => {
      const merchantName = expense.merchant?.name;
      return this.receiptDataHasMerchant(merchantName, rawData, MERCHANT_MATCH_SCORE);
    });
    if (possibleMatchesMerchant.length === 1) {
      return {
        expense: possibleMatchesMerchant[0],
        reason: "Merchant name on the expense was found in the parsed receipt data.",
      };
    }

    // if several expenses matched with receipt by merchant name, we will use those expenses for further matching
    // if a receipt doesn't have a merchant and it hasn't matched to any expense
    // we will filter by other parameters ignoring merchant name filtering
    if (possibleMatchesMerchant.length > 1) {
      possibleMatches = possibleMatchesMerchant;
    }

    // There are more than one expense with the same amount and merchant as on the receipt.
    // Let's see if we can pick one by matching its reference number.
    // Not all of the expenses have reference number, so it's optional step
    ctx.logger.info(
      `Amount and merchant from ${possibleMatches.length} expenses have been found in the receipt data.`,
    );
    ctx.logger.info("Looking for a reference number in the merchant raw name");

    const possibleMatchesRawName = _.filter(possibleMatches, (expense) => {
      const merchantRawName = expense.merchant?.rawName;

      if (!merchantRawName) return false;

      // reference number has 8-13 symbols
      // it contains numbers and put as the second or third word in the merchant raw name
      const [name, word1, word2] = merchantRawName.split(/[\s*#]+/);
      let referenceNumber = name;

      // check whether the second word contains reference number
      if (word1 && this.hasNumbers(word1)) referenceNumber = word1.slice(0, 10);
      let rawNameFound = _.includes(rawData, referenceNumber);

      // check whether the third word contains reference number
      if (!rawNameFound && word2 && this.hasNumbers(word2)) referenceNumber = word2.slice(0, 10);
      rawNameFound = _.includes(rawData, referenceNumber);

      return rawNameFound;
    });
    if (possibleMatchesRawName.length === 1) {
      return {
        expense: possibleMatchesRawName[0],
        reason: "Merchant raw name on the expense was found in the parsed receipt data.",
      };
    }

    //There are more than one expense with the same amount and merchant as on the receipt.
    //Let's see if we can pick one by matching its time.
    ctx.logger.info(
      `Amount and merchant from ${possibleMatches.length} expenses have been found in the receipt data, but they don't contain merchant raw name.`,
    );
    ctx.logger.info("Comparing times on expenses with the time in the receipt data...");
    possibleMatches = _.filter(possibleMatches, (expense) => {
      const expenseMinutes = expense.dateTime.slice(14, 16);
      let minutesFound = _.includes(rawData, `:${expenseMinutes}:`); //Look for :MM: pattern.
      if (!minutesFound) minutesFound = _.includes(rawData, `:${expenseMinutes}`); //Look for :MM pattern.

      if (minutesFound) {
        return true;
      } else {
        ctx.logger.info(
          `Minutes ${expenseMinutes} for expense ${expense.ID} was not found in parsed receipt data. Adding receipt to the receipt bin`,
          {
            expenseID: expense.ID,
            amountInDollars: Utils.penniesToDollars(expense.amount),
            expenseDateTime: expense.dateTime,
            merchantName: expense.merchant?.name,
            merchantRawName: expense.merchant?.rawName,
            status: expense.status,
          },
        );
        return false;
      }
    });
    if (possibleMatches.length === 0) {
      return {
        reason: "No expenses have the same minutes found in the receipt data.",
      };
    }
    if (possibleMatches.length === 1) {
      return {
        expense: possibleMatches[0],
        reason: "Expense has and amount and minutes found in the receipt data.",
      };
    }

    return {
      reason: `${possibleMatches.length} expenses have the same amount and merchant name found in the receipt data.`,
    };
  }

  getReceiptFileName(record: IReceiptRecord): string {
    //Receipt image URI will be in the format
    //  orgID/userID/unexpensed/fileName
    const parts = record.imageURI.split("/");
    return parts.at(-1) || "";
  }

  async getRecords(ctx: IContext): Promise<IReceiptRecord[]> {
    ctx.logger.info("Looking for parsed receipts that need to be matched to expenses.");
    const records = await Receipts.getToMatch(ctx);
    ctx.logger.info(`${records.length} records found to be matched to expenses.`);
    return records;
  }

  logMatchFailMetric(input: {
    ctx: IContext;
    fileName: string;
    originalFormat: string;
    reason: string;
    user: IUser;
  }) {
    const { user, fileName, originalFormat, reason, ctx } = input;

    ctx.logger.info("RECEIPT_MATCH_FAIL", {
      environment: ctx.env,
      fileName,
      originalFormat,
      reason,
      user: `${user.loginID} (${user.firstName} ${user.lastName})`,
    });
  }

  logMatchSuccessMetric(input: {
    ctx: IContext;
    expense: IExpense;
    fileName: string;
    originalFormat: string;
    user: IUser;
  }) {
    const { user, fileName, originalFormat, expense, ctx } = input;
    ctx.logger.info("RECEIPT_MATCH_SUCCESS", {
      environment: ctx.env,
      fileName,
      originalFormat,
      expense,
      user: `${user.loginID} (${user.firstName} ${user.lastName})`,
    });
  }

  async processRecord(record: IReceiptRecord, ctx: IContext) {
    const fileName: string = this.getReceiptFileName(record);
    const originalFormat: string = record.receiptMeta?.originalFormat ?? "unknown";
    const { orgID, userID, parsedReceiptData, ID, status } = record;
    ctx.logger.info("Processing receipt image...", {
      fileName,
      recordID: ID,
    });

    //Create a user-specific context so we can get data for the user.
    const userCTX = Utils.getContext(orgID, userID, ctx);

    //Get the user profile.
    ctx.logger.info(`Getting profile for user ${userID}...`);
    const user: IUser = await Utils.getMe(userCTX);

    userCTX.user = user;

    ctx.logger.info(`Getting expenses for user ${userID}...`);
    const expenses = await Utils.getExpenses(userCTX);
    if (!expenses || expenses.length === 0) {
      this.logMatchFailMetric({
        user,
        fileName,
        originalFormat,
        reason: "User doesn't have any un-processed expenses.",
        ctx,
      });

      record.status = ReceiptRecordStatus.NoMatch;
      await Receipts.update(record, ctx);
      return;
    }

    try {
      const { expense, reason } = this.findMatchingExpense(expenses, parsedReceiptData, userCTX);
      if (!expense) {
        record.status = ReceiptRecordStatus.NoMatch;
        await Receipts.update(record, ctx);

        this.logMatchFailMetric({ user, fileName, originalFormat, reason, ctx });
        return;
      }
      const expenseID = expense.ID;
      await this.attachReceipt(expense, record, ctx);
      ctx.logger.info("Receipt attached to expense.", expense);

      record.status = ReceiptRecordStatus.Matched;
      record.expenseID = expenseID;
      await Receipts.update(record, ctx);
      ctx.logger.info(`Receipt matching record updated successfully with expenseID ${expenseID}`);

      await this.addMetadataToExpense(expense, record, userCTX);
      ctx.logger.info(`Expense ${expenseID} updated successfully.`);

      //At this point, we know the receipt was matched, so we should log the metric here.
      //Everything after doesn't matter as far as the metric is concerned.
      this.logMatchSuccessMetric({ user, fileName, originalFormat, expense, ctx });

      const org = await Organizations.getOrganizationPrivate(orgID, ctx);

      const amountInDollars = Utils.penniesToDollars(expense.amount);
      const merchantName = expense.merchant?.name;
      const message = `A receipt has been matched with $${amountInDollars} at ${merchantName} for ${org.name}.`;

      await this.notifyUser({ user, message, expenseID, orgID, ctx });
    } catch (err) {
      if (
        // @ts-expect-error TS18046
        err.message?.startsWith("The specified key does not exist.") ||
        // @ts-expect-error TS18046
        err.name === "NotFound" ||
        // @ts-expect-error TS18046
        err.statusCode === 404
      ) {
        ctx.logger.info(
          "During the matching process, the receipt was attached manually or deleted.",
        );

        record.status = ReceiptRecordStatus.Error;
        await Receipts.update(record, ctx);
        return;
      }

      ctx.logger.error(`Error while matching receipt to an expense. Record ID: ${ID}`, err);
      return;
    } finally {
      ctx.logger.info(`Receipt Matcher Report: ${originalFormat} receipt - ${status}`, record);
    }
  }

  async notifyUser(input: {
    ctx: IContext;
    expenseID: string;
    message: string;
    orgID: string;
    user: IUser;
  }) {
    const { user, message, expenseID, orgID, ctx } = input;
    if (!user) {
      ctx.logger.warn("No user was found. Push notification will not be sent.");
      return;
    }

    const notification: INotification = {
      title: "Receipt Matched",
      body: message,
      subjectCode: "RECEIPT_MATCHED",
      expenseID,
      orgID,
      userID: user.ID,
    };

    ctx.logger.info(`Sending push notification - "${message}" with expense id "${expenseID}" ...`);
    try {
      await PushNotifications.send(user, notification, ctx);
    } catch (err) {
      ctx.logger.warn("Push notification failed to send to SNS.", err);
    }
  }

  receiptDataHasMerchant(
    merchantName: string,
    parsedReceiptData: string,
    minimumMatchScore = 0.5,
  ): boolean {
    const words = _.words(merchantName);
    const wordCount = words.length;

    //Make sure the parsed data is lower case so we can perform case-insensitive matching.
    const parsedDataLowerCase = parsedReceiptData.toLowerCase();

    //Count how many words are found in the receipt data and then calculate the percentage
    let matches = 0;
    words.forEach((word) => {
      const wordLC = word.toLowerCase();
      if (parsedDataLowerCase.includes(wordLC)) matches++;
    });

    const matchRate = matches / wordCount;
    return matchRate >= minimumMatchScore;
  }

  hasNumbers(name: string): boolean {
    // phone numbers in raw merchant name start with 800, so exclude them
    return /\d/.test(name) && !name.startsWith("800");
  }
}
