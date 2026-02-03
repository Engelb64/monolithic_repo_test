import { describe, expect, it } from "vitest";

import * as Time from "../classes/Time";

describe("Time", function () {
  describe("normalizeDateTime should parse valid datetimes", function () {
    it("ISO8601 timezone offsets are handled properly", function () {
      const dateStr = "2021-01-01T00:00:00-02:00";
      const parsed = Time.normalizeDateTime(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01T02:00:00.000Z");
    });
    it("yyyy-MM-dd HH:mm:ss should parse as ComData/Chicago time by default", function () {
      const dateStr = "2021-01-01 00:00:00";
      const parsed = Time.normalizeDateTime(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01T06:00:00.000Z");
    });
    it("yyyy-MM-dd HH:mm:ss should parse as ComData/Chicago time without leading zeroes", function () {
      const dateStr = "2021-1-1 01:2:3";
      const parsed = Time.normalizeDateTime(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01T07:02:03.000Z");
    });
    it("yyyy-MM-dd HH:mm:ss should parse as UTC when new default is provided", function () {
      const dateStr = "2021-01-01 00:00:00";
      const parsed = Time.normalizeDateTime(dateStr, "UTC");
      expect(parsed, dateStr).to.equal("2021-01-01T00:00:00.000Z");
    });
    it("yyyy-MM-ddTHH:mm:ssZ should parse", function () {
      const dateStr = "2021-01-01T00:00:00Z";
      const parsed = Time.normalizeDateTime(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01T00:00:00.000Z");
    });

    it("normalize date with no time zone option set to true", function () {
      const dateStr = "2022-06-02T06:00:00";
      const parsed = Time.normalizeDateTime(dateStr, undefined, true);
      expect(parsed, dateStr).to.equal("2022-06-02T06:00:00.000");
    });
  });

  describe("normalizeDateTime should fail to parse invalid datetimes", function () {
    it("null should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeDateTime(null as unknown as string);
      expect(parsed, "null").to.be.null;
    });
    it("empty string should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeDateTime("");
      expect(parsed, "empty string").to.be.null;
    });
  });

  describe("normalizeDate should parse valid dates", function () {
    it("yyyy-MM-dd should parse", function () {
      const dateStr = "2021-01-01";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.equal(dateStr);
    });
    it("yyyyMMdd should parse", function () {
      const dateStr = "20210101";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01");
    });
    it("yyyy-MM-dd HH:mm:ss should parse", function () {
      const dateStr = "2021-01-01 01:01:01";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01");
    });
    it("yyyy-MM-ddTHH:mm:ssZ should parse", function () {
      const dateStr = "2021-01-01T01:01:01Z";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01");
    });
    it("ISO8601 timezone offsets are handled but do not affect normalizeDate", function () {
      const dateStr = "2021-01-01T23:00:00-02:00";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("23:00:00");
    });
    it("yyyy-MM-dd should parse", function () {
      const dateStr = "2021-01-01";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.equal("2021-01-01");
    });
  });

  describe("normalizeDate should fail to parse invalid dates", function () {
    it("null should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeDate(null as unknown as string);
      expect(parsed, "null").to.be.null;
    });
    it("empty string should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeDate("");
      expect(parsed, "empty string").to.be.null;
    });
    it("0000-00-00 should fail to parse", function () {
      const dateStr = "0000-00-00";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
    it("YYYY-00-00 should fail to parse", function () {
      const dateStr = "2021-00-00";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
    it("00000000 should fail to parse", function () {
      const dateStr = "00000000";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
    it("yyyyMM should fail to parse", function () {
      // This test exists as a reminder we choose to treat 6-digit dates as
      // invalid because they can be ambiguous. E.g. yyMMdd vs yyyyMM?
      const dateStr = "210102";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
    it("yyMM should fail to parse", function () {
      const dateStr = "2101";
      const parsed = Time.normalizeDate(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
  });

  describe("normalizeTime should parse valid times", function () {
    it("HH:mm:ss should parse with 12h time", function () {
      const dateStr = "10:11:12";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal(dateStr);
    });
    it("HH:mm should parse with 12h time", function () {
      const dateStr = "10:11";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("10:11:00");
    });
    it("HH:mm:ss should parse with 12h time, without seconds", function () {
      const dateStr = "10:11:12";
      const parsed = Time.normalizeTime(dateStr, false);
      expect(parsed, dateStr).to.equal("10:11");
    });
    it("HH:mm:ss should round minutes up when appropriate, without seconds", function () {
      let dateStr = "10:11:29";
      let parsed = Time.normalizeTime(dateStr, false);
      expect(parsed, dateStr).to.equal("10:11");
      dateStr = "10:11:30";
      parsed = Time.normalizeTime(dateStr, false);
      expect(parsed, dateStr).to.equal("10:12");
    });
    it("HH:mm should parse with 12h time, without seconds", function () {
      const dateStr = "10:11";
      const parsed = Time.normalizeTime(dateStr, false);
      expect(parsed, dateStr).to.equal("10:11");
    });
    it("HH:mm:ss should parse with 24h time", function () {
      const dateStr = "22:23:24";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal(dateStr);
    });
    it("HH:mm should parse with 24h time", function () {
      const dateStr = "22:23";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("22:23:00");
    });
    it("HHmmss should parse as a time not a date", function () {
      const dateStr = "210101";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("21:01:01");
    });
    it("yyyy-MM-dd HH:mm:ss should not change the timezone by default", function () {
      const dateStr = "2021-01-01 01:01:01";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("01:01:01");
    });
    it("yyyy-MM-ddTHH:mm:ssZ should parse", function () {
      const dateStr = "2021-01-01T01:01:01Z";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("01:01:01");
    });
    it("ISO8601 timezone offsets are handled but do not affect normalizeTime", function () {
      const dateStr = "2021-01-01T01:00:00-02:00";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.equal("01:00:00");
    });
    it("H:mm should parse as HH:mm", function () {
      const dateStr = "8:01";
      const parsed = Time.normalizeTime(dateStr, false);
      expect(parsed, dateStr).to.equal("08:01");
    });
  });

  describe("normalizeTime should parse invalid times", function () {
    it("null should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeTime(null as unknown as string);
      expect(parsed, "null").to.be.null;
    });
    it("empty string should fail to parse", function () {
      // Catch issues that might be from third-party data typescript can't detect
      const parsed = Time.normalizeTime("");
      expect(parsed, "empty string").to.be.null;
    });
    it("HHmm should fail to parse", function () {
      const dateStr = "2101";
      const parsed = Time.normalizeTime(dateStr);
      expect(parsed, dateStr).to.be.null;
    });
  });

  describe("getInterval should create an array of dates based on duration units and interval", function () {
    it("every 2 weeks", function () {
      const intervals = Time.getInterval(
        "10-01-2023",
        "10-31-2023",
        Time.DurationUnits.weeks,
        2,
        true,
      );
      expect(intervals.length, "null").to.equal(3);
    });
    it("every 2 days", function () {
      const intervals = Time.getInterval(
        "10-01-2023",
        "10-31-2023",
        Time.DurationUnits.days,
        2,
        true,
      );
      expect(intervals.length, "null").to.equal(15);
    });
    it("every month", function () {
      const intervals = Time.getInterval(
        "10-01-2022",
        "10-01-2023",
        Time.DurationUnits.months,
        1,
        true,
      );
      expect(intervals.length, "null").to.equal(12);
    });
  });
});
