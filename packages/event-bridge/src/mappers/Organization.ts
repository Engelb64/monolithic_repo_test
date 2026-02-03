import type { IEventBase } from "../types";
import { decodeID } from "../utils";

enum EventType {
  AddCardProgram = "addCardProgram",
  DeleteCardProgram = "deleteCardProgram",
  KYCComplete = "kycAMLComplete",
  SetStatus = "setStatus",
  Upsert = "upsert",
  Delete = "delete",
}

type IOrganizationEvent = {
  entityType: "organization";
  eventType: EventType | null;
} & IEventBase;

export class Organization {
  static parseEvent(event) {
    const key = decodeID(event.detail?.documentKey?._id);
    const operationType = event.detail?.operationType;
    const document = event.detail?.fullDocument || {};
    const documentBefore = event.detail?.fullDocumentBeforeChange || {};
    const changes = event.detail?.updateDescription?.updatedFields || {};
    const meta = document._meta || {};

    delete document._id;
    delete document._meta;

    const result: IOrganizationEvent = {
      key,
      meta,
      entityType: "organization",
      data: {},
      eventType: null,
    };

    if (changes.status) {
      result.data = { status: changes.status };
      result.eventType = EventType.SetStatus;
      return result;
    }

    if (changes.kycAMLComplete) {
      result.data = { kycAMLComplete: changes.kycAMLComplete };
      result.eventType = EventType.KYCComplete;
      return result;
    }

    if (changes.cardPrograms) {
      // add or delete cardProgram
      const newPrograms = document.cardPrograms || [];
      const oldPrograms = documentBefore.cardPrograms || [];
      const newIDs = newPrograms.map((program) => program.ID);
      const oldIDs = oldPrograms.map((program) => program.ID);

      if (newIDs.length > oldIDs.length) {
        const idToAdd = newIDs.find((id) => !oldIDs.includes(id));
        result.data = newPrograms.find((program) => program.ID === idToAdd);
        result.eventType = EventType.AddCardProgram;
      } else {
        const idToRemove = oldIDs.find((id) => !newIDs.includes(id));
        result.data = { ID: idToRemove };
        result.eventType = EventType.DeleteCardProgram;
      }

      return result;
    }

    if (operationType === "insert" || operationType === "update") {
      result.data = { ...document, ID: key };
      result.eventType = EventType.Upsert;
      if (operationType === "update") {
        result.changes = Object.keys(changes);
      }
      return result;
    }

    if (operationType === "delete") {
      result.data = { ID: key };
      result.eventType = EventType.Delete;
      result.meta = documentBefore._meta || {};
      return result;
    }

    return null;
  }
}
