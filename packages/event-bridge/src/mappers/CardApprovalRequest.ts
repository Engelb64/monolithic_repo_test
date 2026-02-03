import type { IEventBase } from "../types";
import { decodeID } from "../utils";

enum EventType {
  CreateCardApprovalRequest = "createCardApprovalRequest",
}

type ICardApprovalRequestEvent = {
  entityType: "card";
  eventType: EventType | "";
} & IEventBase;

export class CardApprovalRequests {
  static parseEvent(event) {
    const document = event.detail?.fullDocument || {};
    const docKey = event.detail?.documentKey;
    const orgID = decodeID(docKey?._id.orgID);
    const cardApprovalRequestID = decodeID(docKey?._id.ID);
    const operationType = event.detail?.operationType;
    const meta = document._meta || {};

    delete document._id;
    delete document._meta;

    // @ts-expect-error TS2322
    const result: ICardApprovalRequestEvent = {
      key: orgID,
      meta,
      entityType: "card",
      data: {},
      eventType: "",
      skip: meta?.skip,
    };

    if (operationType === "insert") {
      result.data = { cardApprovalRequestID, orgID, ...document };
      result.eventType = EventType.CreateCardApprovalRequest;
      return result;
    }

    return null;
  }
}
