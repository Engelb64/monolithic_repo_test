import { describe, expect, it } from "vitest";

import type { ICard } from "@core/cards-sdk";

import { Service } from "../service";

describe("Card Searching Tests", () => {
  const cards = [
    {
      ID: "1",
      firstName: "Card",
      lastName: "One",
      cardholder: {
        firstName: "John",
        lastName: "Doe",
      },
      last4: "1234",
    },
    {
      ID: "2",
      firstName: "Card",
      lastName: "Two",
      cardholder: {
        firstName: "Jane",
        lastName: "Doe",
      },
      last4: "4567",
    },
    {
      ID: "3",
      firstName: "Card",
      lastName: "Three",
      cardholder: {
        firstName: "John",
        lastName: "Doe",
      },
      last4: "3412",
    },
    {
      ID: "4",
      firstName: "Fuel",
      lastName: "One",
      cardholder: {
        firstName: "Jane",
        lastName: "Doe",
      },
      last4: "4321",
    },
    {
      ID: "5",
      firstName: "Fuel",
      lastName: "Two",
      cardholder: {
        firstName: "Jane",
        lastName: "Doe",
      },
      last4: "6969",
    },
  ] as unknown as ICard[];

  it("should search by firstname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "Card");

    expect(filteredCards).to.have.lengthOf(3);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("2");
    expect(filteredCards[2]?.ID).to.equal("3");
  });

  it("should search by lastname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "One");

    expect(filteredCards).to.have.lengthOf(2);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("4");
  });

  it("should search by firstname + lastname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "Card Three");

    expect(filteredCards).to.have.lengthOf(1);
    expect(filteredCards[0]?.ID).to.equal("3");
  });

  it("should have case insensitive search", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "cArD tHrEE");

    expect(filteredCards).to.have.lengthOf(1);
    expect(filteredCards[0]?.ID).to.equal("3");
  });

  it("should search by cardholder firstname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "John");

    expect(filteredCards).to.have.lengthOf(2);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("3");
  });

  it("should search by cardholder lastname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "Doe");

    expect(filteredCards).to.have.lengthOf(5);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("2");
    expect(filteredCards[2]?.ID).to.equal("3");
    expect(filteredCards[3]?.ID).to.equal("4");
    expect(filteredCards[4]?.ID).to.equal("5");
  });

  it("should search by cardholder firstname + lastname", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "John Doe");

    expect(filteredCards).to.have.lengthOf(2);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("3");
  });

  it("should search by last4", () => {
    const filteredCards = Service.applyCardResponseSearch(cards, "34");

    expect(filteredCards).to.have.lengthOf(2);
    expect(filteredCards[0]?.ID).to.equal("1");
    expect(filteredCards[1]?.ID).to.equal("3");
  });
});
