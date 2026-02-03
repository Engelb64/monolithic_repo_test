import type { IEventBase } from "../types";
import { decodeID } from "../utils";

enum EventType {
  Create = "create",
  Update = "update",
  Rename = "rename",
  Delete = "delete",
}

type ICostCenterEvent = {
  entityType: "costCenter";
  eventType: EventType | "";
} & IEventBase;

export class CostCenter {
  static parseEvent(event) {
    const ID = decodeID(event.detail?.documentKey?._id?.ID);
    const orgID = decodeID(event.detail?.documentKey?._id?.orgID);
    const operationType = event.detail?.operationType;
    const document = event.detail?.fullDocument || {};
    const parentID = decodeID(document.parentID?.ID);
    const documentBefore = event.detail?.fullDocumentBeforeChange || {};
    const meta = document._meta || {};

    delete document._id;
    delete document._meta;
    delete document.parentID;

    // @ts-expect-error TS2322
    const result: ICostCenterEvent = {
      key: orgID,
      meta,
      entityType: "costCenter",
      data: {},
      eventType: "",
      skip: meta?.skip,
    };

    if (operationType === "insert") {
      result.data = { ...document, ID, parentID };
      result.eventType = EventType.Create;
      return result;
    }

    if (operationType === "update") {
      result.data = {
        ...document,
        ID,
        parentCostCenterID: parentID,
      };
      result.eventType =
        document.name === documentBefore.name ? EventType.Update : EventType.Rename;

      return result;
    }

    if (operationType === "delete") {
      result.data = { ID };
      result.eventType = EventType.Delete;
      result.meta = documentBefore._meta || {};
      return result;
    }

    return null;
  }
}
