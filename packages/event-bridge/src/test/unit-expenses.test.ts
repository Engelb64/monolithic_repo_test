import { describe, expect, it } from "vitest";

import { EventBridge } from "..";
import events from "./expenseEvents";
import { checkBasicsInfo } from "./utils";

const orgID = "b6135ae6-216e-43e8-85ee-75978f765f0e";
const expenseID = "b08ae829-5e45-4613-a206-9d713aeac5b4";
const costCenter = "063fed38-6cdc-41b0-96e8-0980db2a6187";
const mileageExpenseID = "b00bacc2-d971-4093-b6e5-119cd27641de";

describe("EventBridge mappers: Expenses: ", () => {
  it("should parse create expense event", () => {
    const costCenterID = "49afa4f0-a736-4358-9de5-195bff9e891a";
    const parsedEvent = EventBridge.parseEvent(events.create);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "create", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.meta.skip).to.equal(false);
    expect(parsedEvent.data.costCenterID).to.equal(costCenterID);
    expect(parsedEvent.data.events.length).to.equal(1);
    expect(parsedEvent.data.isOOP).to.equal(true);
    expect(parsedEvent.data.status).to.equal("unsubmitted");
    expect(parsedEvent.data.splits.length).to.equal(0);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse preCondition custom fields expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.syntheticCustomFields);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(
      parsedEvent.data.customFields["test10068_de438610-da9c-45a5-a757-db26e9226751"],
    ).to.equal("test222");
    expect(parsedEvent.data.userFullName).to.equal("synthesized user");
    expect(parsedEvent.data.userID).to.equal("synthetic-user-id");
  });
  it("should parse merchant expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.merchant);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.merchant.categoryCode).to.equal("8071");
    expect(parsedEvent.data.merchant.ID).to.equal("806d76e9-3bda-4eca-811e-056b8635064a");
    expect(parsedEvent.data.merchant.name).to.equal("ANY LAB TEST NOW");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
    expect(parsedEvent.data.userID).to.equal("6034dca8096fe500686545ce");
    expect(parsedEvent.data.notReadyToSubmitReason).to.equal(
      "expenseTypeID is required but has NOT been provided.",
    );
  });
  it("should parse amount expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.amount);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.amount).to.equal(44400);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
    expect(parsedEvent.data.fields.forex.billingCurrency.name).to.equal("USD");
    expect(parsedEvent.data.fields.forex.billingCurrency.amountTotal).to.equal(44400);
    expect(parsedEvent.data.fields.forex.originatingCurrency.amountRaw).to.equal(44400);
  });
  it("should parse customFields with Approvers expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.customFieldsWithApprovers);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    const eventCustomFields = parsedEvent.data.batch.customFields;
    expect(eventCustomFields["u_384def41-8637-4ddf-8ccf-00fa38e52e2a"]).to.equal("cumpleaño");
    expect(eventCustomFields["terry25_d75d36f4-7856-4500-b87f-814af6a91901"]).to.equal("one");
    expect(eventCustomFields["cv311130_066071ee-e8cc-46ca-89fd-03a337a9464c"]).to.equal(
      "CV3-11130 Item 2",
    );
    expect(eventCustomFields["testmapprule_3920b62b-706a-4185-abf2-6ae6abc4b1f5"]).to.equal("1");
    expect(parsedEvent.data.batch.approvers.length).to.equal(1);
    const [approver] = parsedEvent.data.batch.approvers;
    expect(approver.status).to.equal("conditional");
    expect(approver.userFullName).to.equal("AAadefault AAApprover");
    expect(approver.userID).to.equal("6351afcc6a09ca835ae5e043");
    expect(parsedEvent.data.batch.userFullName).to.equal("synthesized user");
    expect(parsedEvent.data.batch.userID).to.equal("synthetic-user-id");
  });
  it("should parse dateTime expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.dateTime);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.amount).to.equal(44400);
    expect(parsedEvent.data.dateTime).to.deep.equal(new Date("2023-03-01T11:31:01.000Z"));
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse flags expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.flags);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "batch", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    const [flag] = parsedEvent.data.batch.addFlag.flag;
    expect(flag.source).to.equal("policy");
    expect(flag.group.name).to.equal("Overdue");
    expect(flag.group.type).to.equal("overdue");
    expect(flag.description).to.equal("Expense must be reviewed 2 days after submission");
    expect(flag.title).to.equal("Delinquent submission");
    expect(flag.type).to.equal("delinquentSubmission");
    expect(flag.ID).to.equal("ac7c729c-55f0-452d-80b8-1a9437ec5cfe");
  });
  it("should parse ExpenseType and RemoveFlag expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.expenseTypeAndRemoveFlag);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "batch", entityType: "expense" });
    expect(parsedEvent.data.batch.update.expenseTypeID).to.equal(
      "a641714f-d246-403e-a8a4-0e6d2dad25a5",
    );
    expect(parsedEvent.data.batch.update.userFullName).to.equal("FM Forms");
    expect(parsedEvent.data.batch.removeFlag.flagID[0]).to.equal(
      "ac7c729c-55f0-452d-80b8-1a9437ec5cfe",
    );
  });
  it("should parse costCenter expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.costCenter);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.amount).to.equal(44400);
    expect(parsedEvent.data.costCenterID).to.equal(costCenter);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse purpose expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.purpose);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.amount).to.equal(44400);
    expect(parsedEvent.data.purpose).to.equal("test");
    expect(parsedEvent.data.status).to.equal("readyToSubmit");
    expect(parsedEvent.data.requiresAttention).to.equal(false);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse notes expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.notes);
    expect(parsedEvent.data.ID).to.equal(expenseID);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.notes).to.equal("test notes");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse customField expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.customField);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.customFields["class_36cc57eb-323b-462b-97c7-46495696523d"]).to.equal(
      "COBRA Administration",
    );
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse missing receipt expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.missingReceipt);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.receiptAffidavit.receiptAffidavitAvailable).to.equal(true);
    expect(parsedEvent.data.status).to.equal("readyToSubmit");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse addReceipt expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.addReceipt);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.hasReceipts).to.equal(true);
    expect(parsedEvent.data.receiptAffidavit.receiptAffidavitAvailable).to.equal(false);
    expect(parsedEvent.data.typesOfReceipts[0]).to.equal("image/png");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse deleteReceipt expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.deleteReceipt);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.hasReceipts).to.equal(false);
    expect(parsedEvent.data.typesOfReceipts.length).to.equal(0);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse addComment expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.addComment);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "addComment", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.comment).to.equal("add Comment for test");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse addSplit expense event", () => {
    const splitID = "9c28ef1b-7d68-46c0-9e08-06e55ba54bfc";
    const parsedEvent = EventBridge.parseEvent(events.addSplit);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.splits.length).to.equal(1);
    const [split] = parsedEvent.data.splits;
    expect(split.ID).to.not.equal(expenseID);
    expect(split.ID).to.equal(splitID);
    expect(split.costCenterID).to.equal(costCenter);
    expect(split.expenseTypeID).to.equal("01afb448-948f-4089-991e-a06d69fb7415");
    expect(split.amount).to.equal(0);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse updateSplitSynthetic expense event", () => {
    const splitID = "9c28ef1b-7d68-46c0-9e08-06e55ba54bfc";
    const parsedEvent = EventBridge.parseEvent(events.updateSplitSynthetic);
    const [split] = parsedEvent.data.splits;
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(split.ID).to.not.equal(expenseID);
    expect(split.ID).to.equal(splitID);
    expect(parsedEvent.data.userFullName).to.equal("synthesized user");
    expect(parsedEvent.data.userID).to.equal("synthetic-user-id");
    expect(split.flags.length).to.equal(0);
  });
  it("should parse updateCCInSplit expense event", () => {
    const splitID = "9c28ef1b-7d68-46c0-9e08-06e55ba54bfc";
    const parsedEvent = EventBridge.parseEvent(events.updateCCInSplit);
    const [split] = parsedEvent.data.splits;
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(split.ID).to.equal(splitID);
    expect(split.costCenterID).to.not.equal(costCenter);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse removeSplit with changes expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.removeSplitWithChanges);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.splits.length).to.equal(0);
    expect(parsedEvent.data.hasSplits).to.equal(false);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse removeSplit without changes expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.removeSplitWithoutChanges);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.splits.length).to.equal(0);
    expect(parsedEvent.data.hasSplits).to.equal(false);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse addAttendees expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.addAttendees);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.attendees.length).to.equal(4);
    expect(parsedEvent.data.attendees[0].fullName).to.equal("FM Forms");
    expect(parsedEvent.data.attendees[0].relationship).to.equal("Employee");
    expect(parsedEvent.data.attendees[1].fullName).to.equal("Test Attendees");
    expect(parsedEvent.data.attendees[1].relationship).to.equal("Customer");
    expect(parsedEvent.data.attendees[2].fullName).to.equal("Test guest");
    expect(parsedEvent.data.attendees[2].relationship).to.equal("Business guest");
    expect(parsedEvent.data.attendees[3].fullName).to.equal("Test Custom User");
    expect(parsedEvent.data.attendees[3].relationship).to.equal("Custom111");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse editAttendees expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.editAttendees);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.attendees.length).to.equal(2);
    expect(parsedEvent.data.attendees[0].fullName).to.equal("FM Forms");
    expect(parsedEvent.data.attendees[0].relationship).to.equal("Employee");
    expect(parsedEvent.data.attendees[1].fullName).to.equal("Test Attendees");
    expect(parsedEvent.data.attendees[1].relationship).to.equal("Customer");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse currency expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.currency);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
    const forexCustomField = parsedEvent.data.customFields.level2Data.forex;
    expect(forexCustomField.billingCurrencyCode).to.equal("USD");
    expect(forexCustomField.billingCurrencySymbol).to.equal("$");
    expect(forexCustomField.billedAmount).to.equal(1202);
    expect(forexCustomField.foreignAmount).to.equal(44400);
    expect(forexCustomField.foreignCurrencyCode).to.equal("UAH");
    expect(forexCustomField.foreignCurrencyName).to.equal("Ukrainian Hryvnias");
    expect(forexCustomField.foreignCurrencySymbol).to.equal("₴");
    expect(forexCustomField.foreignTotalAmount).to.equal(44400);
    const forexField = parsedEvent.data.fields.forex;
    expect(forexField.exchangeRate).to.equal(0.027077);
    expect(forexField.billingCurrency.symbol).to.equal("$");
    expect(forexField.billingCurrency.namePlural).to.equal("US Dollars");
    expect(forexField.billingCurrency.name).to.equal("USD");
    expect(forexField.billingCurrency.amountTotal).to.equal(1202);
    expect(forexField.billingCurrency.amountRaw).to.equal(1202);
    expect(forexField.originatingCurrency.symbol).to.equal("₴");
    expect(forexField.originatingCurrency.namePlural).to.equal("Ukrainian Hryvnias");
    expect(forexField.originatingCurrency.name).to.equal("UAH");
    expect(forexField.originatingCurrency.amountTotal).to.equal(44400);
    expect(forexField.originatingCurrency.amountRaw).to.equal(44400);
  });
  it("should parse changeCurrencyAmount expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.changeCurrencyAmount);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
    expect(parsedEvent.data.amount).to.equal(152300);
    const forexCustomField = parsedEvent.data.customFields.level2Data.forex;
    expect(forexCustomField.billingCurrencyCode).to.equal("USD");
    expect(forexCustomField.billingCurrencySymbol).to.equal("$");
    expect(forexCustomField.billedAmount).to.equal(152300);
    expect(forexCustomField.foreignAmount).to.equal(5624700);
    expect(forexCustomField.foreignCurrencyCode).to.equal("UAH");
    expect(forexCustomField.foreignCurrencyName).to.equal("Ukrainian Hryvnias");
    expect(forexCustomField.foreignCurrencySymbol).to.equal("₴");
    expect(forexCustomField.foreignTotalAmount).to.equal(5624700);
    const forexField = parsedEvent.data.fields.forex;
    expect(forexField.exchangeRate).to.equal(0.027077);
    expect(forexField.billingCurrency.symbol).to.equal("$");
    expect(forexField.billingCurrency.namePlural).to.equal("US Dollars");
    expect(forexField.billingCurrency.name).to.equal("USD");
    expect(forexField.billingCurrency.amountTotal).to.equal(152300);
    expect(forexField.billingCurrency.amountRaw).to.equal(152300);
    expect(forexField.originatingCurrency.symbol).to.equal("₴");
    expect(forexField.originatingCurrency.namePlural).to.equal("Ukrainian Hryvnias");
    expect(forexField.originatingCurrency.name).to.equal("UAH");
    expect(forexField.originatingCurrency.amountTotal).to.equal(5624700);
    expect(forexField.originatingCurrency.amountRaw).to.equal(5624700);
  });
  it("should parse submit expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.submit);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "submit", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.status).to.equal("submitted");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse sendBackFM expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.sendBackFM);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "batch", entityType: "expense" });
    expect(parsedEvent.data.batch.addComment.comment).to.equal("Send back Expense by FM");
    expect(parsedEvent.data.batch.addComment.ID).to.equal(expenseID);
    expect(parsedEvent.data.batch.addComment.userFullName).to.equal("Finance Manager");
    expect(parsedEvent.data.batch.sendBack.ID).to.equal(expenseID);
    expect(parsedEvent.data.batch.sendBack.message).to.equal("Send back Expense by FM");
    expect(parsedEvent.data.batch.sendBack.status).to.equal("readyToSubmit");
    expect(parsedEvent.data.batch.sendBack.type).to.equal("manager");
    expect(parsedEvent.data.batch.sendBack.userFullName).to.equal("Finance Manager");
  });
  it("should parse approver expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.setApprover);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "batch", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    const [approver] = parsedEvent.data.batch.update.approvers;
    expect(approver.dateTime).to.deep.equal(new Date("2023-03-17T16:33:04.597Z"));
    expect(approver.status).to.equal("conditional");
    expect(approver.userFullName).to.equal("AAadefault AAApprover");
    expect(approver.userID).to.equal("6351afcc6a09ca835ae5e043");
    expect(parsedEvent.data.batch.update.userFullName).to.equal("synthesized user");
  });
  it("should parse approveByApprover expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.approveByApprover);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.approvedDateTime).to.equal("2023-03-17T17:30:04.464Z");
    expect(parsedEvent.data.currentApprover).to.equal(null);
    expect(parsedEvent.data.status).to.equal("approved");
    const [approver] = parsedEvent.data.approvers;
    expect(approver.userFullName).to.equal("AAadefault AAApprover");
    expect(approver.userID).to.equal("6351afcc6a09ca835ae5e043");
    expect(approver.status).to.equal("approved");
    expect(approver.dateTime).to.deep.equal(new Date("2023-03-17T17:30:04.464Z"));
  });
  it("should parse archived expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.archived);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "lock", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(expenseID);
    expect(parsedEvent.data.status).to.equal("readyToPost");
    expect(parsedEvent.data.userFullName).to.equal("Finance Manager");
  });
  it("should parse deny expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.deny);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "reject", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("62ade7c1-8b6a-44d0-a0f0-a9b4a89c7462");
    expect(parsedEvent.data.status).to.equal("rejected");
    expect(parsedEvent.data.rejectedBy.fullName).to.equal("FM Forms");
    expect(parsedEvent.data.rejectedBy.userID).to.equal("6034dca8096fe500686545ce");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse unsubmittedSettle expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.unsubmittedSettle);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("8e3ed2be-05aa-469f-bb7e-70ddadfa2c44");
    expect(parsedEvent.data.status).to.equal("unsubmitted");
    expect(parsedEvent.meta.skip).to.equal(true);
    expect(parsedEvent.skip).to.equal(true);
  });
  // readyToSubmitSettle
  it("should parse readyToSubmitSettle expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.readyToSubmitSettle);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("57fe83c9-43b3-4537-b0cf-1d470f9496f4");
    expect(parsedEvent.data.status).to.equal("readyToSubmit");
    expect(parsedEvent.meta.skip).to.equal(true);
    expect(parsedEvent.skip).to.equal(true);
  });
  it("should parse exportInfo  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.exportInfo);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("814ee560-c4bd-43b1-970d-09b0b2a7f341");
    expect(parsedEvent.data.exportInfo.exportDateTime).to.equal("2020-05-15T18:33:14.681Z");
    expect(parsedEvent.data.exportInfo.status).to.equal("error");
    expect(parsedEvent.data.exportInfo.errors.length).to.equal(1);
    expect(parsedEvent.data.exportInfo.errors[0]).to.equal("Test Error 5");
    expect(parsedEvent.data.fields.forex).to.not.be.undefined;
    expect(parsedEvent.data.userFullName).to.equal("SP 01 iOS Team");
  });
  it("should parse lastEventDateTime  expense event", () => {
    const changes = events.lastEventDateTime.detail?.updateDescription?.updatedFields;
    expect(Object.keys(changes).length).to.equal(4);
    const parsedEvent = EventBridge.parseEvent(events.lastEventDateTime);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("42416692-8940-47e3-92df-b7d09b9f4230");
    expect(parsedEvent.data.lastEventDateTime).to.deep.equal(new Date("2023-02-26T00:53:24.564Z"));
    expect(parsedEvent.data.events.length).to.equal(3);
    expect(parsedEvent.data.userFullName).to.equal("SP 01 iOS Team");
    expect(parsedEvent.meta.skip).to.equal(true);
    expect(parsedEvent.skip).to.equal(true);
  });
  it("should parse policyRanDateTime  expense event", () => {
    const changes = events.policyRanDateTime.detail?.updateDescription?.updatedFields;
    expect(Object.keys(changes).length).to.equal(5);
    const parsedEvent = EventBridge.parseEvent(events.policyRanDateTime);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("b262dddd-c15f-4fd8-ae61-4a0934e80411");
    expect(parsedEvent.data.lastEventDateTime).to.deep.equal(new Date("2023-03-19T20:01:06.913Z"));
    expect(parsedEvent.data.policyRanDateTime).to.deep.equal(new Date("2023-03-19T20:01:06.913Z"));
    expect(parsedEvent.data.userID).to.equal("GLOBAL_POLICY_RUN_SERVICE");
    expect(parsedEvent.meta.skip).to.equal(true);
    expect(parsedEvent.skip).to.equal(true);
  });
  it("should parse mileageRout  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageRout);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(0);
    expect(mileage.route[0].label).to.equal("4444 Westheimer Road, Houston, TX, USA");
    expect(mileage.route[1].label).to.equal("");
    expect(mileage.route[0].ID).to.equal("ChIJXZ_aahTBQIYRW4r0LXNXm2g");
    expect(mileage.route[0].location.lat).to.equal(29.7424124);
    expect(mileage.route[0].location.lng).to.equal(-95.45312829999999);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse mileageAddSecondRout  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageAddSecondRout);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    expect(parsedEvent.data.amount).to.equal(14444);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(25120);
    expect(mileage.route[0].label).to.equal("4444 Westheimer Road, Houston, TX, USA");
    expect(mileage.route[1].label).to.equal("4445 Rock Quarry Road, Dallas, TX, USA");
    expect(mileage.route[0].ID).to.equal("ChIJXZ_aahTBQIYRW4r0LXNXm2g");
    expect(mileage.route[1].ID).to.equal("ChIJazFVxuKaToYRYEtMo054r0k");
    expect(mileage.route[0].location.lat).to.equal(29.7424124);
    expect(mileage.route[0].location.lng).to.equal(-95.45312829999999);
    expect(mileage.route[1].location.lat).to.equal(32.7526557);
    expect(mileage.route[1].location.lng).to.equal(-96.88788219999999);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse mileageAddStop  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageAddStop);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    expect(parsedEvent.data.amount).to.equal(120221);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(209080.00000000003);
    expect(mileage.route[0].label).to.equal("4444 Westheimer Road, Houston, TX, USA");
    expect(mileage.route[1].label).to.equal("4444 West Vine Street, Kissimmee, FL, USA");
    expect(mileage.route[2].label).to.equal("4445 Rock Quarry Road, Dallas, TX, USA");
    expect(mileage.route[0].ID).to.equal("ChIJXZ_aahTBQIYRW4r0LXNXm2g");
    expect(mileage.route[1].ID).to.equal("ChIJ0TgNw9qD3YgRdJUM1QKyvPw");
    expect(mileage.route[2].ID).to.equal("ChIJazFVxuKaToYRYEtMo054r0k");
    expect(mileage.route[0].location.lat).to.equal(29.7424124);
    expect(mileage.route[0].location.lng).to.equal(-95.45312829999999);
    expect(mileage.route[1].location.lat).to.equal(28.3016812);
    expect(mileage.route[1].location.lng).to.equal(-81.45913980000002);
    expect(mileage.route[2].location.lat).to.equal(32.7526557);
    expect(mileage.route[2].location.lng).to.equal(-96.88788219999999);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse mileageDeleteStop  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageDeleteStop);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    expect(parsedEvent.data.amount).to.equal(14444);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(25120);
    expect(mileage.route[0].label).to.equal("4444 Westheimer Road, Houston, TX, USA");
    expect(mileage.route[1].label).to.equal("4445 Rock Quarry Road, Dallas, TX, USA");
    expect(mileage.route[0].ID).to.equal("ChIJXZ_aahTBQIYRW4r0LXNXm2g");
    expect(mileage.route[1].ID).to.equal("ChIJazFVxuKaToYRYEtMo054r0k");
    expect(mileage.route[0].location.lat).to.equal(29.7424124);
    expect(mileage.route[0].location.lng).to.equal(-95.45312829999999);
    expect(mileage.route[1].location.lat).to.equal(32.7526557);
    expect(mileage.route[1].location.lng).to.equal(-96.88788219999999);
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse mileageRoundTrip  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageRoundTrip);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    expect(parsedEvent.data.amount).to.equal(28888);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(50240);
    expect(mileage.route[0].label).to.equal("4444 Westheimer Road, Houston, TX, USA");
    expect(mileage.route[1].label).to.equal("4445 Rock Quarry Road, Dallas, TX, USA");
    expect(mileage.route[0].ID).to.equal("ChIJXZ_aahTBQIYRW4r0LXNXm2g");
    expect(mileage.route[1].ID).to.equal("ChIJazFVxuKaToYRYEtMo054r0k");
    expect(mileage.route[0].location.lat).to.equal(29.7424124);
    expect(mileage.route[0].location.lng).to.equal(-95.45312829999999);
    expect(mileage.route[1].location.lat).to.equal(32.7526557);
    expect(mileage.route[1].location.lng).to.equal(-96.88788219999999);
    expect(mileage.isRoundTrip).to.equal(true);
    expect(mileage.distanceMode).to.equal("Calculate by route");
    expect(mileage.distanceUnits).to.equal("mi");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse mileageEnterManually  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.mileageEnterManually);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal(mileageExpenseID);
    expect(parsedEvent.data.amount).to.equal(0);
    const { mileage } = parsedEvent.data.fields;
    expect(mileage.distance).to.equal(0);
    expect(mileage.route.length).to.equal(0);
    expect(mileage.isRoundTrip).to.equal(false);
    expect(mileage.distanceMode).to.equal("Enter manually");
    expect(mileage.distanceUnits).to.equal("mi");
    expect(parsedEvent.data.userFullName).to.equal("FM Forms");
  });
  it("should parse travel  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.travel);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("b09adc9c-fa1b-4f15-ba72-6f7e338c209d");
    expect(parsedEvent.data.fields.travel).to.not.be.undefined;
    expect(parsedEvent.data.fields.travel.isTravelRelated).to.equal(true);
    expect(parsedEvent.data.fields.travel.tripID).to.equal("75d28f55-17be-42a5-8352-4d7afa790d03");
    expect(parsedEvent.data.fields.travel.booking).to.not.be.undefined;
    expect(parsedEvent.data.userFullName).to.equal("Center Support");
  });
  it("should parse reimbursementPaymentDate  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.reimbursementPaymentDate);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("2f2cb8b5-2a40-4526-b9ff-b379f8b25c91");
    expect(parsedEvent.data.fields.reimbursement).to.not.be.undefined;
    expect(parsedEvent.data.fields.reimbursement.scheduledPaymentDateTime).to.equal(
      "2023-03-21T14:43:14.889Z",
    );
    expect(parsedEvent.data.userFullName).to.equal("synthesized user");
  });
  it("should parse reimbursementOrgDirectPolicy  expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.reimbursementOrgDirectPolicy);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("2f2cb8b5-2a40-4526-b9ff-b379f8b25c91");
    expect(parsedEvent.data.fields.reimbursement).to.not.be.undefined;
    expect(parsedEvent.data.fields.reimbursement.isOrgDirectPolicy).to.equal(true);
    expect(parsedEvent.data.userFullName).to.equal("JM FM");
  });
  it("should parse unarchive expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.unarchive);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("d4fe5810-bfb3-47f1-b4df-4b159d0a630b");
    expect(parsedEvent.data.userFullName).to.equal("Spender One");
    expect(parsedEvent.data.status).to.equal("approved");
  });
  it("should parse notReadyToSubmitReason expense event", () => {
    const parsedEvent = EventBridge.parseEvent(events.notReadyToSubmitReason);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "expense" });
    expect(parsedEvent.data.ID).to.equal("e2e58fb7-e78a-4cf6-9116-de58566c0460");
    expect(parsedEvent.data.userFullName).to.equal("Spender One");
    expect(parsedEvent.data.form.version).to.equal("2023-03-13T20:29:46.964Z");
  });
});
