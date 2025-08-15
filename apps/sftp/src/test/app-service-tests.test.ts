import { afterAll, beforeEach, describe, expect } from "vitest";

import { it, setup, teardown } from "./setup-unit-tests";
import { buildS3Event } from "./utils";

describe("Handle SFTP import", () => {
  beforeEach(setup);
  afterAll(teardown);

  it("Handle invalid file name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/test.csv"));
    expect(spies.handleInvalidFile).toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.replaceS3File).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Processed files should be ignored", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/processed/test.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.replaceS3File).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Template files should be ignored", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/templates/test.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.replaceS3File).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Delegate files should be ignored", async ({ callSns, spies }) => {
    await callSns(buildS3Event("delegate-cc473638-dee0-4b13-9801-829349a32ae4/Users.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.replaceS3File).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Invalid format files should be ignored", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.replaceS3File).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Handle default import", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/users.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Handle custom import by ID in file path with csv format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by name in file path with csv format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/custom.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by ID in file path with txt format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.txt"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by name in file path with txt format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/custom.txt"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by name in file path with wrong format should send file into failed folder", async ({
    callSns,
    spies,
  }) => {
    await callSns(buildS3Event("12345/custom.jpeg"));
    expect(spies.handleInvalidFile).toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.replaceS3File).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
  });

  it("Handle users import with employee in file name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/employee.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle users import with employees in file name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/employees.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle users import with user in file name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/user.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle users import with lower case", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/users.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle custom import by ID in file path with csv format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by name in file path with csv format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/custom.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by ID in file path with txt format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.txt"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle custom import by name in file path with txt format", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/custom.txt"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.verifyListItemsFile).toHaveBeenCalled();
  });

  it("Handle users import with lower case", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/users.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle users import with upper case", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/USERS.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).toHaveBeenCalled();
  });

  it("Handle users import with invalid name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/USERS1.csv"));
    expect(spies.handleInvalidFile).toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.importUsersVerify).not.toHaveBeenCalled();
  });

  it("Handle mapping rules import file path with csv format", async ({ callSns, spies }) => {
    spies.getIsMappingRules.mockImplementation(() => true);

    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.handleMappingRules).toHaveBeenCalled();
    expect(spies.importMappingRulesVerify).toHaveBeenCalled();
  });

  it("Handle mapping rules import file with false mapping rule", async ({ callSns, spies }) => {
    spies.getIsMappingRules.mockImplementation(() => false);

    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).toHaveBeenCalled();
    expect(spies.handleMappingRules).not.toHaveBeenCalled();
    expect(spies.importMappingRulesVerify).not.toHaveBeenCalled();
  });

  it("Handle mapping rules changed file path with csv format", async ({ callSns, spies }) => {
    spies.getIsMappingRulesColumnsMatchesFieldID.mockImplementation(() => true);

    await callSns(buildS3Event("12345/f7e47531-cac2-4745-bc20-0de026b1eed4.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.handleMappingRules).not.toHaveBeenCalled();
    expect(spies.importMappingRulesVerify).not.toHaveBeenCalled();
  });

  it("Handle cost centers import with space in name", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/cost centers.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).not.toHaveBeenCalled();
    expect(spies.importCostCenterVerify).toHaveBeenCalled();
  });

  it("Handle cost centers import without spaces", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/costcenters.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).not.toHaveBeenCalled();
    expect(spies.importCostCenterVerify).toHaveBeenCalled();
  });

  it("Handle cost centers import with diff case", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/cOstCenTers.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).not.toHaveBeenCalled();
    expect(spies.importCostCenterVerify).toHaveBeenCalled();
  });

  it("Handle cost center import with diff case", async ({ callSns, spies }) => {
    await callSns(buildS3Event("12345/cOstCenTer.csv"));
    expect(spies.handleInvalidFile).not.toHaveBeenCalled();
    expect(spies.handleCustomListImport).not.toHaveBeenCalled();
    expect(spies.verifyListItemsFile).not.toHaveBeenCalled();
    expect(spies.importListItems).not.toHaveBeenCalled();
    expect(spies.handleDefaultImport).toHaveBeenCalled();
    expect(spies.importUsersVerify).not.toHaveBeenCalled();
    expect(spies.importCostCenterVerify).toHaveBeenCalled();
  });
});
