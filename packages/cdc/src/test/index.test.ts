import type { DynamoDBRecord } from "aws-lambda";
import { describe, expect, it } from "vitest";

import { calculateRelevantEvents } from "..";
import { getCDCS3Key, getEventApproximateCreationDateTime } from "../dynamodb";

describe("CDC", () => {
  describe("CDC Shared", () => {
    it("calculateRelevantEvents calculates differences", () => {
      const newImage = { a: 1, b: 1 };
      const oldImage = { a: 2, b: 1 };
      const events = calculateRelevantEvents({ newImage, oldImage, pathsToCheck: ["a", "b"] });
      expect(events).to.deep.equal({ a: { new: 1, old: 2 } });
    });
    it("calculateRelevantEvents detects deleted values", () => {
      const newImage = {};
      const oldImage = { a: 1 };
      const events = calculateRelevantEvents({ newImage, oldImage, pathsToCheck: ["a", "b"] });
      expect(events).to.deep.equal({ a: { new: undefined, old: 1 } });
    });
    it("calculateRelevantEvents detects new values", () => {
      const newImage = { a: 1 };
      const oldImage = {};
      const events = calculateRelevantEvents({ newImage, oldImage, pathsToCheck: ["a", "b"] });
      expect(events).to.deep.equal({ a: { new: 1, old: undefined } });
    });
  });
  describe("CDC DynamoDB", () => {
    it("getEventApproximateCreationDateTime extracts a date", () => {
      const testDate = new Date("2025-01-01T00:01:00.111Z");
      const approxCreationTime = getEventApproximateCreationDateTime({
        dynamodb: { ApproximateCreationDateTime: Math.floor(testDate.getTime() / 1000) },
      } as DynamoDBRecord).toISOString();
      expect(approxCreationTime).toBe("2025-01-01T00:01:00.000Z");
    });

    it(
      "getEventApproximateCreationDateTime defaults to now",
      {
        // Retry on the tiny chance this runs right on the microsecond between seconds
        retry: 2,
      },
      () => {
        const approxCreationTime = getEventApproximateCreationDateTime({});
        const approxCreationSeconds = Math.floor(approxCreationTime.getTime() / 1000);

        expect(approxCreationSeconds).toBe(Math.floor(Date.now() / 1000));
      },
    );

    it("getCDCS3Key formats correctly", () => {
      const s3Key = getCDCS3Key("TestTable", {
        eventID: "eventID",
        dynamodb: {
          ApproximateCreationDateTime: Math.floor(
            new Date("2025-01-01T00:01:00.111Z").getTime() / 1000,
          ),
          SequenceNumber: "seqNumber",
        },
      });
      expect(s3Key).to.equal("dynamodb-cdc-TestTable/2025-01-01T00:01_seqNumber_eventID.json");
    });
  });
});
