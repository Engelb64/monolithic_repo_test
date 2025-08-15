import { describe, expect, it } from "vitest";

import type { ICard } from "@core/cards-sdk";

import { Service } from "../service";

describe("Card Sorting Tests", () => {
  it("should sort by cardholder first name in ascending order by default", () => {
    const cards = [
      {
        ID: "1",
        cardholder: {
          firstName: "Bbb",
          lastName: "Aaa",
        },
      },
      {
        ID: "2",
        cardholder: {
          firstName: "Aaa",
          lastName: "Bbb",
        },
      },
      {
        ID: "3",
        cardholder: {
          firstName: "Ccc",
          lastName: "Aaa",
        },
      },
      {
        ID: "4",
        cardholder: {
          firstName: "Aaa",
          lastName: "Aaa",
        },
      },
      {
        ID: "5",
        cardholder: {
          firstName: "Eee",
          lastName: "Aaa",
        },
      },
      {
        ID: "6",
        cardholder: {
          firstName: "Ggg",
          lastName: "Aaa",
        },
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards);

    expect(sortedCards).to.have.lengthOf(6);
    expect(sortedCards[0]?.ID).to.equal("2");
    expect(sortedCards[1]?.ID).to.equal("4");
    expect(sortedCards[2]?.ID).to.equal("1");
    expect(sortedCards[3]?.ID).to.equal("3");
    expect(sortedCards[4]?.ID).to.equal("5");
    expect(sortedCards[5]?.ID).to.equal("6");
  });

  it("should sort by cardholder first name using default ascending order", () => {
    const cards = [
      {
        ID: "1",
        cardholder: {
          firstName: "Bbb",
          lastName: "Aaa",
        },
      },
      {
        ID: "2",
        cardholder: {
          firstName: "Aaa",
          lastName: "Bbb",
        },
      },
      {
        ID: "3",
        cardholder: {
          firstName: "Ccc",
          lastName: "Aaa",
        },
      },
      {
        ID: "4",
        cardholder: {
          firstName: "Aaa",
          lastName: "Aaa",
        },
      },
      {
        ID: "5",
        cardholder: {
          firstName: "Eee",
          lastName: "Aaa",
        },
      },
      {
        ID: "6",
        cardholder: {
          firstName: "Ggg",
          lastName: "Aaa",
        },
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "cardholderName");

    expect(sortedCards).to.have.lengthOf(6);
    expect(sortedCards[0]?.ID).to.equal("2");
    expect(sortedCards[1]?.ID).to.equal("4");
    expect(sortedCards[2]?.ID).to.equal("1");
    expect(sortedCards[3]?.ID).to.equal("3");
    expect(sortedCards[4]?.ID).to.equal("5");
    expect(sortedCards[5]?.ID).to.equal("6");
  });

  it("should sort by cardholder first name usinge descending order", () => {
    const cards = [
      {
        ID: "1",
        cardholder: {
          firstName: "Bbb",
          lastName: "Aaa",
        },
      },
      {
        ID: "2",
        cardholder: {
          firstName: "Aaa",
          lastName: "Bbb",
        },
      },
      {
        ID: "3",
        cardholder: {
          firstName: "Ccc",
          lastName: "Aaa",
        },
      },
      {
        ID: "4",
        cardholder: {
          firstName: "Aaa",
          lastName: "Aaa",
        },
      },
      {
        ID: "5",
        cardholder: {
          firstName: "Eee",
          lastName: "Aaa",
        },
      },
      {
        ID: "6",
        cardholder: {
          firstName: "Ggg",
          lastName: "Aaa",
        },
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "cardholderName|desc");

    expect(sortedCards).to.have.lengthOf(6);
    expect(sortedCards[0]?.ID).to.equal("6");
    expect(sortedCards[1]?.ID).to.equal("5");
    expect(sortedCards[2]?.ID).to.equal("3");
    expect(sortedCards[3]?.ID).to.equal("1");
    expect(sortedCards[4]?.ID).to.equal("2");
    expect(sortedCards[5]?.ID).to.equal("4");
  });

  it("should sort by card name (non-custom cards at the bottom, ascending order)", () => {
    const cards = [
      {
        ID: "1",
        firstName: "card-Bbb",
        lastName: "card-Aaa",
        cardholder: {
          firstName: "Bbb",
          lastName: "Aaa",
        },
      },
      {
        ID: "2",
        cardholder: {
          firstName: "Aaa",
          lastName: "Bbb",
        },
      },
      {
        ID: "3",
        firstName: "card-Ccc",
        lastName: "card-Aaa",
        cardholder: {
          firstName: "Ccc",
          lastName: "Aaa",
        },
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "cardName|asc");

    expect(sortedCards).to.have.lengthOf(3);
    expect(sortedCards[0]?.ID).to.equal("1");
    expect(sortedCards[1]?.ID).to.equal("3");
    expect(sortedCards[2]?.ID).to.equal("2");
  });

  it("should sort by card name (non-custom cards at the bottom, descending order)", () => {
    const cards = [
      {
        ID: "1",
        firstName: "card-Bbb",
        lastName: "card-Aaa",
        cardholder: {
          firstName: "Bbb",
          lastName: "Aaa",
        },
      },
      {
        ID: "2",
        cardholder: {
          firstName: "Aaa",
          lastName: "Bbb",
        },
      },
      {
        ID: "3",
        firstName: "card-Ccc",
        lastName: "card-Aaa",
        cardholder: {
          firstName: "Ccc",
          lastName: "Aaa",
        },
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "cardName|desc");

    expect(sortedCards).to.have.lengthOf(3);
    expect(sortedCards[0]?.ID).to.equal("3");
    expect(sortedCards[1]?.ID).to.equal("1");
    expect(sortedCards[2]?.ID).to.equal("2");
  });

  it("should sort by limit in ascending order", () => {
    const cards = [
      {
        ID: "1",
        limit: 50000,
      },
      {
        ID: "2",
        limit: 123,
      },
      {
        ID: "3",
        limit: 999,
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "limit|asc");

    expect(sortedCards).to.have.lengthOf(3);
    expect(sortedCards[0]?.ID).to.equal("2");
    expect(sortedCards[1]?.ID).to.equal("3");
    expect(sortedCards[2]?.ID).to.equal("1");
  });

  it("should sort by limit in descending order", () => {
    const cards = [
      {
        ID: "1",
        limit: 50000,
      },
      {
        ID: "2",
        limit: 123,
      },
      {
        ID: "3",
        limit: 999,
      },
    ] as unknown as ICard[];

    const sortedCards = Service.applyCardResponseSorting(cards, "limit|desc");

    expect(sortedCards).to.have.lengthOf(3);
    expect(sortedCards[0]?.ID).to.equal("1");
    expect(sortedCards[1]?.ID).to.equal("3");
    expect(sortedCards[2]?.ID).to.equal("2");
  });
});
