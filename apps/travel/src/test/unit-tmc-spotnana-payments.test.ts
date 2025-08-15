import { describe, expect, it } from "vitest";

import { CardFormat } from "@core/cards-sdk";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";
import {
  CardCompanyEnum,
  CreditCardAccessAccessTypeEnum,
  type TNormalizedBookerInfo,
  type TNormalizedPaymentInfos,
  type TNormalizedTravelerInfo,
} from "@core/tmcs";

import { matchAndScoreSpenderCards } from "../SpenderMatcher";
import type { TNormalizedCard } from "../Types";

describe("Spotnana Payment Identification", () => {
  it("should identify correct spender card out of 2 similar, with only paymentInfos", () => {
    const cardholderID = fake.cid.ID();
    const matchCard: TNormalizedCard = {
      ID: fake.cid.ID(),
      cardFirstName: "First",
      cardFormat: CardFormat.physical,
      cardLastName: "Name",
      cardholderFirstName: "First",
      cardholderID,
      cardholderLastName: "Name",
      expirationYYMM: "2401",
      last4: "1234",
      statusCode: "",
    };

    // Don't let someone accidentally delete test data
    Expect.exists(matchCard.cardFirstName);
    Expect.exists(matchCard.cardLastName);

    const orgCards: TNormalizedCard[] = [
      {
        // Second card should be similar to first but with a poorly-matching name
        ...matchCard,
        ID: fake.cid.ID(),
        cardFirstName: "DontMatch" + matchCard.cardFirstName,
        cardholderFirstName: "DontMatch" + matchCard.cardholderFirstName,
        cardholderID: fake.cid.ID(),
      },
      // Make sure the target card appears last in the list, so we know the return is sorted by score
      matchCard,
    ];

    Expect.exists(orgCards?.[0]?.cardFirstName);
    expect(matchCard.cardFirstName).to.not.equal(orgCards[0].cardFirstName);

    const paymentInfos: TNormalizedPaymentInfos[] = [
      {
        accessTypes: [CreditCardAccessAccessTypeEnum.PERSONAL],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.MASTERCARD,
        expirationYYMM: matchCard.expirationYYMM,
        labels: [],
        last4: matchCard.last4,
        names: [`${matchCard.cardFirstName} ${matchCard.cardLastName}`],
      },
    ];

    const matches = matchAndScoreSpenderCards({
      bookerInfo: [],
      travelerInfo: [],
      paymentInfos,
      orgCards,
    });

    expect(matches, "should be one match for one paymentInfo record").toHaveLength(1);
    Expect.exists(matches?.[0]?.cardScores);
    Expect.exists(matches[0].cardScores[0]);
    Expect.exists(matches[0].cardScores[1]);
    expect(matches[0].cardScores, "should be have two matching cards").toHaveLength(2);
    expect(matches[0].cardScores[0].scoreType).to.equal("payment");
    expect(matches[0].cardScores[0].card.ID).to.equal(matchCard.ID);
    expect(matches[0].cardScores[0].score).to.toBeGreaterThan(matches[0].cardScores[1].score);
  });

  it("should identify correct spender card out of 2 similar; name from bookerInfo", () => {
    const cardholderID = fake.cid.ID();
    const matchCard: TNormalizedCard = {
      ID: fake.cid.ID(),
      cardFirstName: "First",
      cardFormat: CardFormat.physical,
      cardLastName: "Name",
      cardholderFirstName: "First",
      cardholderID,
      cardholderLastName: "Name",
      expirationYYMM: "2401",
      last4: "1234",
      statusCode: "",
    };

    // Don't let someone accidentally delete test data
    Expect.exists(matchCard.cardFirstName);
    Expect.exists(matchCard.cardLastName);

    const bookerInfo: TNormalizedBookerInfo[] = [
      {
        email: "user@example.com",
        names: [`${matchCard.cardFirstName} ${matchCard.cardLastName}`],
      },
    ];

    const orgCards: TNormalizedCard[] = [
      {
        // Second card should be similar to first but with a poorly-matching name
        ...matchCard,
        ID: fake.cid.ID(),
        cardFirstName: "DontMatch" + matchCard.cardFirstName,
        cardholderFirstName: "DontMatch" + matchCard.cardholderFirstName,
        cardholderID: fake.cid.ID(),
      },
      // Make sure the target card appears last in the list, so we know the return is sorted by score
      matchCard,
    ];

    Expect.exists(orgCards?.[0]?.cardFirstName);
    expect(matchCard.cardFirstName).to.not.equal(orgCards[0].cardFirstName);

    const paymentInfos: TNormalizedPaymentInfos[] = [
      {
        accessTypes: [CreditCardAccessAccessTypeEnum.PERSONAL],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.MASTERCARD,
        expirationYYMM: matchCard.expirationYYMM,
        labels: [],
        last4: matchCard.last4,
        names: [],
      },
    ];

    const matches = matchAndScoreSpenderCards({
      bookerInfo,
      travelerInfo: [],
      paymentInfos,
      orgCards,
    });

    expect(matches, "should be one match for one paymentInfo record").toHaveLength(1);
    Expect.exists(matches?.[0]?.cardScores);
    Expect.exists(matches[0].cardScores[0]);
    Expect.exists(matches[0].cardScores[1]);
    expect(matches[0].cardScores, "should be have two matching cards").toHaveLength(2);
    expect(matches[0].cardScores[0].card.ID).to.equal(matchCard.ID);
    expect(matches[0].cardScores[0].scoreType).to.equal("booker");
    expect(matches[0].cardScores[0].score).to.toBeGreaterThan(matches[0].cardScores[1].score);
  });

  it("should identify correct spender card out of 2 similar; name from travelerInfo", () => {
    const cardholderID = fake.cid.ID();
    const matchCard: TNormalizedCard = {
      ID: fake.cid.ID(),
      cardFirstName: "First",
      cardFormat: CardFormat.physical,
      cardLastName: "Name",
      cardholderFirstName: "First",
      cardholderID,
      cardholderLastName: "Name",
      expirationYYMM: "2401",
      last4: "1234",
      statusCode: "",
    };

    // Don't let someone accidentally delete test data
    Expect.exists(matchCard.cardFirstName);
    Expect.exists(matchCard.cardLastName);

    const orgCards: TNormalizedCard[] = [
      {
        // Second card should be similar to first but with a poorly-matching name
        ...matchCard,
        ID: fake.cid.ID(),
        cardFirstName: "DontMatch" + matchCard.cardFirstName,
        cardholderFirstName: "DontMatch" + matchCard.cardholderFirstName,
        cardholderID: fake.cid.ID(),
      },
      // Make sure the target card appears last in the list, so we know the return is sorted by score
      matchCard,
    ];

    Expect.exists(orgCards?.[0]?.cardFirstName);
    expect(matchCard.cardFirstName).to.not.equal(orgCards[0].cardFirstName);

    const paymentInfos: TNormalizedPaymentInfos[] = [
      {
        accessTypes: [CreditCardAccessAccessTypeEnum.PERSONAL],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.MASTERCARD,
        expirationYYMM: matchCard.expirationYYMM,
        labels: [],
        last4: matchCard.last4,
        names: [],
      },
    ];

    const travelerInfo: TNormalizedTravelerInfo[] = [
      {
        email: "user@example.com",
        names: [
          {
            family1: matchCard.cardLastName,
            family2: "",
            given: matchCard.cardFirstName,
            middle: "",
            preferred: "",
            suffix: "",
          },
        ],
      },
    ];

    const matches = matchAndScoreSpenderCards({
      bookerInfo: [],
      travelerInfo,
      paymentInfos,
      orgCards,
    });

    expect(matches, "should be one match for one paymentInfo record").toHaveLength(1);
    Expect.exists(matches?.[0]?.cardScores);
    Expect.exists(matches[0].cardScores[0]);
    Expect.exists(matches[0].cardScores[1]);
    expect(matches[0].cardScores, "should be have two matching cards").toHaveLength(2);
    expect(matches[0].cardScores[0].card.ID).to.equal(matchCard.ID);
    expect(matches[0].cardScores[0].scoreType).to.equal("traveler");
    expect(matches[0].cardScores[0].score).to.toBeGreaterThan(matches[0].cardScores[1].score);
  });

  it("should return null if no mastercard is found", () => {
    const paymentInfos: TNormalizedPaymentInfos[] = [
      {
        accessTypes: [],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.VISA,
        expirationYYMM: "4001",
        labels: [],
        last4: "1234",
        names: [],
      },
      {
        accessTypes: [],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.AMEX,
        expirationYYMM: "4001",
        labels: [],
        last4: "1234",
        names: [],
      },
    ];

    const matches = matchAndScoreSpenderCards({
      bookerInfo: [],
      travelerInfo: [],
      paymentInfos,
      orgCards: [],
    });

    expect(matches).toHaveLength(0);
  });

  it("should return empty array if mastercard has no matches", () => {
    const paymentInfos: TNormalizedPaymentInfos[] = [
      {
        accessTypes: [],
        addressLines: [],
        applicableTo: [],
        company: CardCompanyEnum.MASTERCARD,
        expirationYYMM: "4001",
        labels: [],
        last4: "1234",
        names: [],
      },
    ];

    const matches = matchAndScoreSpenderCards({
      bookerInfo: [],
      travelerInfo: [],
      paymentInfos,
      orgCards: [],
    });

    Expect.exists(matches);
    expect(matches).toHaveLength(0);
  });
});
