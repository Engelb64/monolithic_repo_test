import { describe, expect, it } from "vitest";

import { EventBridge } from "..";
import * as events from "./events";
import { checkBasicsInfo } from "./utils";

const orgID = "b823aa52-98cb-4f1d-b2b5-07a755a7d0e6";

describe("EventBridge mappers: Organizations: ", () => {
  it("should parse create organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.create);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "upsert", entityType: "organization" });
    expect(parsedEvent.data.ID).to.equal(orgID);
    expect(parsedEvent.data.name).to.equal("Test-Org-Name");
  });

  it("should parse update organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.update);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "upsert", entityType: "organization" });
    expect(parsedEvent.data.shippingAddress.city).to.equal("yes");
    expect(parsedEvent.changes[0]).to.equal("shippingAddress");
  });

  it("should parse delete organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.delete);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "delete", entityType: "organization" });
    expect(parsedEvent.data.ID).to.equal(orgID);
  });

  it("should parse setStatus organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.setStatus);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "setStatus", entityType: "organization" });
    expect(parsedEvent.data.status).to.equal("archived");
  });

  it("should parse kycComplete organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.kycComplete);
    checkBasicsInfo({
      orgID,
      parsedEvent,
      eventType: "kycAMLComplete",
      entityType: "organization",
    });
    expect(parsedEvent.data.kycAMLComplete).to.equal(true);
  });

  it("should parse addCardProgram organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.addCardProgram);
    checkBasicsInfo({
      orgID,
      parsedEvent,
      eventType: "addCardProgram",
      entityType: "organization",
    });
    expect(parsedEvent.data.ID).to.equal("M-001|TM001");
    expect(parsedEvent.data.programID).to.equal("Comdata Credit");
    expect(parsedEvent.data.active).to.equal(true);
    expect(parsedEvent.data.issueCards).to.equal(true);
    expect(parsedEvent.data.comdataID.accountCode).to.equal("M-001");
    expect(parsedEvent.data.comdataID.customerID).to.equal("TM001");
  });

  it("should parse deleteCardProgram organization event", () => {
    const parsedEvent = EventBridge.parseEvent(events.organization.deleteCardProgram);
    checkBasicsInfo({
      orgID,
      parsedEvent,
      eventType: "deleteCardProgram",
      entityType: "organization",
    });
    expect(parsedEvent.data.ID).to.equal("M-001|TM001");
  });

  it("should create SNS event from eventBridge event", () => {
    const ctx = {
      env: "test",
      accountID: "test-acc-id",
      config: {
        region: "us-test-1",
      },
    };

    const snsEvent = EventBridge.prepareSNSEvent(ctx, events.organization.createSNS);
    const parsedMessage = JSON.parse(snsEvent?.Message ?? "");

    expect(snsEvent?.TopicArn).to.equal(
      "arn:aws:sns:us-test-1:test-acc-id:eventbus-organization-upsert-test",
    );
    expect(snsEvent?.MessageAttributes.slot.StringValue).to.equal("stable");
    expect(snsEvent?.Message).to.be.a("string");
    expect(parsedMessage.data.ID).to.equal(orgID);
    expect(parsedMessage.data.name).to.equal("Test-Org-Name");
  });

  it("should create SNS event with changes from eventBridge update event", () => {
    const ctx = {
      env: "test",
      accountID: "test-acc-id",
      config: {
        region: "us-test-1",
      },
    };

    const snsEvent = EventBridge.prepareSNSEvent(ctx, events.organization.update);
    const parsedMessage = JSON.parse(snsEvent?.Message ?? "");

    expect(snsEvent?.TopicArn).to.equal(
      "arn:aws:sns:us-test-1:test-acc-id:eventbus-organization-upsert-test",
    );
    expect(snsEvent?.Message).to.be.a("string");
    expect(parsedMessage.data.ID).to.equal(orgID);
    expect(parsedMessage.data.name).to.equal("Test-Org-Name");
    expect(parsedMessage.changes).to.exist;
  });
});
