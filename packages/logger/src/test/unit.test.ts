import { describe, expect, it, vi } from "vitest";

import { CenterLogger } from "../CenterLogger";

describe("CenterLogger", () => {
  describe("constructor options", () => {
    it("should accept logLevel argument as a string", function () {
      const logger = new CenterLogger("testType", "v1", "testLevel");
      expect(logger.level).to.be.equal("testLevel");
    });

    it("should accept logLevel as an option", function () {
      const logger = new CenterLogger("testType", "v1", { level: "testLevel" });
      expect(logger.level).to.be.equal("testLevel");
    });

    it("should have default sizeLimitInKB value", () => {
      const logger = new CenterLogger("testType", "v1", {});
      expect(logger.sizeLimitInKB).to.be.equal(
        Number(process.env.CLOUDWATCH_MAX_LOG_SIZE_IN_KB ?? "") || 230,
      );
    });

    it("should receive sizeLimitInKB as a number", () => {
      const logger = new CenterLogger("testType", "v1", {
        sizeLimitInKB: 200,
      });
      expect(logger.sizeLimitInKB).to.be.equal(200);
    });

    it("should fallback to env, if no level provided", function () {
      process.env.CID_LOG_LEVEL = "testLevel";
      const logger = new CenterLogger("testType", "v1");
      expect(logger.level).to.be.equal("testLevel");
    });

    it("should fallback to `info` level (default)", function () {
      delete process.env.CID_LOG_LEVEL;
      const logger = new CenterLogger("testType", "v1");
      expect(logger.level).to.be.equal("info");
    });
  });

  describe("alias", () => {
    const logger = new CenterLogger("testType", "v1");

    it("should report normally with no alias set", function () {
      logger.info("this is a non-aliased log entry", { with: "data" });
    });

    it("should report normally with new alias set", function () {
      logger.set("alias", "f3");
      logger.info("this is an aliased log entry", { with: "alias" });
    });
  });

  it("should reduce size of an object according to a limit", () => {
    const testObj = {
      outer_one: {
        middle_one: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
        middle_two: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
      },
      outer_two: {
        middle_one: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
        middle_two: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
      },
      outer_three: {
        middle_one: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
        middle_two: {
          inner_one: "one",
          inner_two: "two",
          inner_three: "three",
          inner_four: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        },
      },
    };

    const logger = new CenterLogger("testType", "v1", {
      sizeLimitInKB: 0.5,
    });

    expect(testObj, "testObj should be instance of Object").to.be.instanceOf(Object);
    const originalSizeInKB = logger.getSizeInBytes(testObj);

    const reducedObj = logger.reduceSize(testObj);
    expect(reducedObj, "reducedObj should be instance of Object").to.be.instanceOf(Object);
    const newSizeInKB = logger.getSizeInBytes(reducedObj);

    expect(newSizeInKB, "newSizeInKB should be less than originalSizeInKB").to.be.lessThan(
      originalSizeInKB,
    );
    expect(
      originalSizeInKB,
      "originalSizeInKB should be greater than newSizeInKB",
    ).to.be.greaterThan(newSizeInKB);
  });

  describe("userInfo", () => {
    it("should add user info to log record", function () {
      const logger = new CenterLogger("testType", "v1", { level: "debug" });
      logger.set({ userid: "test-user-id" });
      logger.set({ orgid: "test-org-id" });
      logger.set({ requestmeta: { caller: "test-caller" } });
      const consoleStub = vi.spyOn(process.stdout, "write");

      consoleStub.mockImplementation((message) => {
        const data = JSON.parse(message as string);
        try {
          expect(data).to.be.an("object");
          expect(data.userid).to.equal("test-user-id");
          expect(data.orgid).to.equal("test-org-id");
          expect(data.requestmeta.caller).to.equal("test-caller");
          expect(data.logBody).to.equal("test info message");
          consoleStub.mockRestore();
          return true;
        } catch {
          consoleStub.mockRestore();
          return false;
        }
      });

      logger.info("test info message");
    });
  });
});
