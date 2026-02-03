import { expect } from "vitest";

export const checkBasicsInfo = ({
  orgID,
  parsedEvent,
  eventType,
  entityType,
}: {
  entityType: string;
  eventType: string;
  orgID: string;
  parsedEvent: any;
}) => {
  expect(parsedEvent.key).to.equal(orgID);
  expect(parsedEvent.meta.alias).to.equal("stable");
  expect(parsedEvent.entityType).to.equal(entityType);
  expect(parsedEvent.eventType).to.equal(eventType);
};
