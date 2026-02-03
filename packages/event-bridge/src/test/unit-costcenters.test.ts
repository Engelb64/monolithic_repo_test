import { describe, expect, it } from "vitest";

import { EventBridge } from "..";
import * as events from "./events";
import { checkBasicsInfo } from "./utils";

const orgID = "b823aa52-98cb-4f1d-b2b5-07a755a7d0e6";
const costCenterID = "9eb4c101-af77-4fe0-b8b1-b38a52a91bb2";

describe("EventBridge mappers: CostCenters: ", () => {
  it("should parse create costcenter event", () => {
    const parsedEvent = EventBridge.parseEvent(events.costcenter.create);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "create", entityType: "costCenter" });
    expect(parsedEvent.data.ID).to.equal(costCenterID);
    expect(parsedEvent.data.name).to.equal("Mongo-test");
  });

  it("should parse update costcenter event", () => {
    const parsedEvent = EventBridge.parseEvent(events.costcenter.update);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "update", entityType: "costCenter" });
    expect(parsedEvent.data.externalID).to.equal("12345");
  });

  it("should parse rename costcenter event", () => {
    const parsedEvent = EventBridge.parseEvent(events.costcenter.rename);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "rename", entityType: "costCenter" });
    expect(parsedEvent.data.name).to.equal("Mongo-test-renamed");
  });

  it("should parse delete costcenter event", () => {
    const parsedEvent = EventBridge.parseEvent(events.costcenter.delete);
    checkBasicsInfo({ orgID, parsedEvent, eventType: "delete", entityType: "costCenter" });
    expect(parsedEvent.data.ID).to.equal(costCenterID);
  });

  it("should create SNS event from eventBridge event", () => {
    const ctx = {
      env: "test",
      accountID: "test-acc-id",
      config: {
        region: "us-test-1",
      },
    };

    const snsEvent = EventBridge.prepareSNSEvent(ctx, events.costcenter.createSNS);
    // @ts-expect-error this needs to be looked at
    const parsedMessage = JSON.parse(snsEvent.Message);

    expect(snsEvent?.TopicArn).to.equal(
      "arn:aws:sns:us-test-1:test-acc-id:eventbus-costcenter-create-test",
    );
    expect(snsEvent?.MessageAttributes.slot.StringValue).to.equal("stable");
    expect(snsEvent?.Message).to.be.a("string");
    expect(parsedMessage.data.ID).to.equal(costCenterID);
    expect(parsedMessage.data.name).to.equal("Mongo-test");
    expect(parsedMessage.data.archived).to.equal(false);
    expect(parsedMessage.data.externalID).to.equal(null);
    // changes property should not exist on cost center events
    expect(parsedMessage.changes).to.not.exist;
  });
});
