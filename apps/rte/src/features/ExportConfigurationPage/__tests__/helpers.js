import { columnLettersToNumber, numberToColumnLetters } from "../helpers";

describe("numberToColumnLetters", () => {
  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(1)).toEqual("A");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(27)).toEqual("AA");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(28)).toEqual("AB");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(52)).toEqual("AZ");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(54)).toEqual("BB");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(677)).toEqual("ZA");
  });

  it("should return the correct letter", async () => {
    expect(numberToColumnLetters(702)).toEqual("ZZ");
  });
});

describe("columnLettersToNumber", () => {
  it("should return the correct number", async () => {
    expect(columnLettersToNumber("A")).toEqual(1);
  });

  it("should return the correct number", async () => {
    expect(columnLettersToNumber("AA")).toEqual(27);
  });

  it("should return the correct number", async () => {
    expect(columnLettersToNumber("AB")).toEqual(28);
  });

  it("should return the correct number", async () => {
    expect(columnLettersToNumber("BB")).toEqual(54);
  });

  it("should return the correct number", async () => {
    expect(columnLettersToNumber("ZA")).toEqual(677);
  });
});
