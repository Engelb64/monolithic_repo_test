import _ from "lodash";
import { describe, expect, it } from "vitest";

import { CardFormat, CardStatus, type ICardEntry } from "@core/cards-sdk";
import { RoleCode, type IUser } from "@core/common";

import {
  CardEntryFilter,
  getNormalizedCardFormats,
  getNormalizedCardStatuses,
} from "../CardEntryFilter";

describe("Card Filtering Tests", () => {
  describe("normalize", () => {
    it("should normalize CardStatus", () => {
      // Pass in a list of mixed-case and fake values.
      const normalized = getNormalizedCardStatuses(
        `${CardStatus.Open.toUpperCase()},not-real, ${CardStatus.Closed}`,
      );
      expect(normalized.size, "should exclude not-real status").to.equal(2);
      expect(normalized.has(CardStatus.Open)).to.be.true;
      expect(normalized.has(CardStatus.Closed)).to.be.true;
    });
    it("should normalize CardFormat", () => {
      const normalized = getNormalizedCardFormats(
        `${CardFormat.physical.toUpperCase()},not-real, ${CardFormat.virtual}`,
      );
      expect(normalized.size, "should exclude not-real format").to.equal(2);
      expect(normalized.has(CardFormat.physical)).to.be.true;
      expect(normalized.has(CardFormat.virtual)).to.be.true;
    });
  });

  describe("guestCard", () => {
    it("should allow guest cards", () => {
      const users = [
        {
          ID: "1",
          roles: [RoleCode.guestTraveler],
        },
        {
          ID: "2",
          roles: [RoleCode.SP],
        },
      ] as unknown as IUser[];

      const usersMap = _.keyBy(users, "ID");
      const filter = CardEntryFilter.guestCard(true, usersMap);
      expect(filter).to.be.false;

      const cards = users.map((user) => {
        return {
          ID: `card-${user.ID}`,
          cardholderID: user.ID,
        } as unknown as ICardEntry;
      });

      const filteredCards = CardEntryFilter.applyFilters(cards, filter);
      expect(filteredCards).toHaveLength(users.length);
    });

    it("should not allow guest cards", () => {
      const users = [
        {
          ID: "1",
          roles: [RoleCode.guestTraveler],
        },
        {
          ID: "2",
          roles: [RoleCode.SP],
        },
        {
          ID: "3",
          roles: [RoleCode.SP],
        },
      ] as unknown as IUser[];

      const usersMap = _.keyBy(users, "ID");
      const filter = CardEntryFilter.guestCard(false, usersMap);
      expect(filter).to.not.be.false;

      let numNonGuestCards = 0;
      const cards = users.map((user) => {
        if (!user.roles.includes(RoleCode.guestTraveler)) {
          numNonGuestCards++;
        }
        return {
          ID: `card-${user.ID}`,
          cardholderID: user.ID,
        } as unknown as ICardEntry;
      });

      const filteredCards = CardEntryFilter.applyFilters(cards, filter);
      expect(filteredCards).toHaveLength(numNonGuestCards);
    });
  });
});
