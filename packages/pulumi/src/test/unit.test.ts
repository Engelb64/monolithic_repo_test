import path from "path";
import { describe, expect, it } from "vitest";

import { findFiles } from "../lambda/shared";

describe("Pulumi helpers", () => {
  it("findFiles finds files with full paths", () => {
    // Search for a couple patterns that we know exist.
    // This test will need to be updated if the files are renamed.
    const files = findFiles({
      searchFolder: path.join(__dirname, ".."),
      match: ["lambda/share*.ts", "**/unit.test.ts"],
    });
    expect(files).to.include(path.join(__dirname, "..", "lambda/shared.ts"));
    expect(files).to.include(path.join(__dirname, "..", "test/unit.test.ts"));
  });
  it("findFiles finds files with relative paths", () => {
    // Search for a couple patterns that we know exist.
    // This test will need to be updated if the files are renamed.
    const files = findFiles({
      searchFolder: path.join(__dirname, ".."),
      match: ["lambda/share*.ts", "**/unit.test.ts"],
      relativePaths: true,
    });
    expect(files).to.include("lambda/shared.ts");
    expect(files).to.include("test/unit.test.ts");
  });
});
