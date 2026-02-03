import { afterEach, describe, expect, it, vi } from "vitest";

import { Env } from "@core/common";
import { Expect } from "@core/test-utils";

import { backupForm } from "../backup-form";
import { groupBy, sh } from "../utils";

describe("Form backup testing", { timeout: 80_000 }, () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    // clean up test artifacts
    await sh("rm ./output/*");
  });
  it("runs without breaking", async () => {
    // Console logs are noisy, so turn them off for this test.
    vi.spyOn(console, "log").mockReturnValue(undefined);
    vi.spyOn(console, "info").mockReturnValue(undefined);

    const hadErrors = await backupForm({
      env: Env.stage,
      region: "us-west-2",
      loggerFileName: "backup",
      orgIDs: ["0000"],
      dryRun: true,
    });
    expect(hadErrors, "backup script should run without error").toBeFalsy();

    const { stdout } = (await sh("ls ./output")) as { stdout: string };
    const files = stdout.split("\n");
    const copy = files.find((file) => file.includes("json"));
    Expect.exists(copy, "Expected a JSON file to be created in the output directory.");

    const { default: data } = await import(`./output/${copy}`);

    const grouped: { Form: object[]; Section: object[] } | undefined = groupBy(data, "type") as
      | { Form: object[]; Section: object[] }
      | undefined;
    let formMapByName, sectionMapByName;
    if (grouped?.Form) {
      formMapByName = groupBy(grouped.Form, "name");
    }
    if (grouped?.Section) {
      sectionMapByName = groupBy(grouped.Section, "name");
    }
    for (const formName of [
      "Mileage Expense Form",
      "General Expense Form",
      "Personal Expense Form",
    ]) {
      expect(formMapByName[formName]).to.exist;
    }

    for (const sectionName of [
      "Mileage Details",
      "OOP Transaction Details",
      "Car rental",
      "Lodging",
      "Transaction Details",
      "Trip Details",
      "Airfare",
      "Booking",
    ]) {
      expect(sectionMapByName[sectionName]).to.exist;
    }
  });
});
