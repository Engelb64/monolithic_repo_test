import { getApprovalDateFromEvents, getNestedCurrencyValues, objectify } from "../index";
import {
  fakeEventsApproved,
  fakeEventsApprovedMultiple,
  fakeEventsApprovedThenDenied,
  mockedCurrencyField,
} from "./mocks";

describe("test getApprovalDateFromEvents", () => {
  it("should return the latest timestamp of an approved event 1", () => {
    expect(getApprovalDateFromEvents(fakeEventsApproved, "approved")).toBe(
      "2021-02-10T22:04:04.352Z",
    );
    expect(getApprovalDateFromEvents(fakeEventsApprovedMultiple, "approved")).toBe(
      "2021-02-19T21:51:15.256Z",
    );
    expect(getApprovalDateFromEvents(fakeEventsApprovedMultiple, "rejected")).toBe("");
  });
  it("should return the latest timestamp of an approved event 2", () => {
    expect(getApprovalDateFromEvents(fakeEventsApprovedMultiple, "approved")).toBe(
      "2021-02-19T21:51:15.256Z",
    );
    expect(getApprovalDateFromEvents(fakeEventsApprovedMultiple, "rejected")).toBe("");
  });
  it("should return the latest timestamp of an rejected event", () => {
    expect(getApprovalDateFromEvents(fakeEventsApprovedThenDenied, "rejected")).toBe(
      "2021-02-22T18:21:04.884Z",
    );
    expect(getApprovalDateFromEvents(fakeEventsApprovedThenDenied, "approved")).toBe("");
  });
});

describe("converts a string and another variable", () => {
  it("return turn a string and another value to an object", () => {
    expect(objectify("ZZZ", "fields.forex.originatingCurrency.name")).toEqual({
      fields: { forex: { originatingCurrency: { name: "ZZZ" } } },
    });
    expect(objectify("woop", "i.i.i.i.j.k")).toEqual({
      i: { i: { i: { i: { j: { k: "woop" } } } } },
    });
  });
});

describe("getNestedCurrencyValues", () => {
  it("overwrites a nested fields of either currency name or amount raw, with new values in a stringified form", () => {
    expect(
      getNestedCurrencyValues("fields.forex.originatingCurrency.name", "ZZZ", mockedCurrencyField),
    ).toEqual({
      fields: {
        __typename: "Fields",
        forex: {
          __typename: "ForexField",
          originatingCurrency: {
            __typename: "CurrencyField",
            name: "ZZZ",
            amountRaw: 32320,
          },
        },
      },
    });
    expect(
      getNestedCurrencyValues(
        "fields.forex.originatingCurrency.amountRaw",
        888,
        mockedCurrencyField,
      ),
    ).toEqual({
      fields: {
        __typename: "Fields",
        forex: {
          __typename: "ForexField",
          originatingCurrency: {
            __typename: "CurrencyField",
            name: "CAD",
            amountRaw: 888,
          },
        },
      },
    });
  });
});
