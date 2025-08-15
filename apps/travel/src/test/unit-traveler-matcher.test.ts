import { afterAll, describe, vi } from "vitest";

import { BookingType, Users, type ILevel2Data } from "@core/center-sdk";
import { ITravelArrangerUserTypes, RoleCode, type IUser } from "@core/common";
import { Expect } from "@core/test-utils";

import {
  airlineProductCodes,
  compareManyStrings,
  compareNames,
  compareStrings,
  matchTravelerName,
  tokenizeCenterUserName,
  tokenizeL2DataName,
} from "../TravelerMatcher";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

const falseDuplicateUser = { firstName: "MICHAEL", lastName: "SMITH", ID: "6" };

const user: IUser = {
  firstName: "Christopher",
  lastName: "Adams",
  ID: "99",
  delegateOf: [
    { firstName: "Chris", lastName: "O'Connell", ID: "1" },
    { firstName: "Ted", lastName: "Smith", ID: "2" },
    { firstName: "Dan", lastName: "Lee", ID: "3" },
    falseDuplicateUser,
  ],
  travelArrangerOfInfo: {
    userType: ITravelArrangerUserTypes.Employees,
    users: [
      { firstName: "Jose", lastName: "Weiss", ID: "4" },
      {
        firstName: "Maria",
        lastName: "Rodriguez-Lopez",
        ID: "5",
      },
      falseDuplicateUser,
    ],
  },
  loginID: "",
  orgID: "",
  emailAddress: "",
  cards: [],
  roles: [],
  hasToggle: () => true,
  hasRole: () => true,
  highestRole: () => RoleCode.SP,
};

/** Creates a bare-minimum level2data value that works for name matching */
function airfarePassengerL2(passengerName: string): ILevel2Data {
  return {
    airfare: [
      {
        passengerName,
      },
    ],
  } as ILevel2Data;
}

/** Creates a bare-minimum level2data value that works for name matching */
function vehiclePassengerL2(renterName: string): ILevel2Data {
  return {
    rental: [
      {
        renterName,
      },
    ],
  } as ILevel2Data;
}

describe("Basic Comparisons", () => {
  describe("compareStrings", () => {
    it("should have a zero score if both strings are blank", ({ expect }) => {
      expect(compareStrings("", "")).to.equal(0);
    });
    it("should have a zero score if either string is blank", ({ expect }) => {
      expect(compareStrings("", "value")).to.equal(0);
      expect(compareStrings("value", "")).to.equal(0);
    });
    it("Normalized equal strings should match", ({ expect }) => {
      expect(compareStrings("THIS STRING", "thisstring")).to.equal(1);
    });
  });
  describe("compareManyStrings", () => {
    it("should have a zero score if target string is blank", ({ expect }) => {
      expect(compareManyStrings("", [""])).to.equal(0);
      expect(compareManyStrings("", ["value"])).to.equal(0);
      expect(compareManyStrings([""], "")).to.equal(0);
      expect(compareManyStrings([""], ["value"])).to.equal(0);
    });
    it("should have a zero score if all comparison strings are blank", ({ expect }) => {
      expect(compareManyStrings("value", [""])).to.equal(0);
      expect(compareManyStrings(["value"], "")).to.equal(0);
    });
    it("Normalized equal strings should match", ({ expect }) => {
      expect(compareManyStrings("THIS STRING", ["thisstring", "other string"])).to.equal(1);
    });
    it("Best comparison strings should win, regardless of case", ({ expect }) => {
      // normalized "matchme" should win with a perfect match
      expect(
        compareManyStrings(["matchMe", "dont match 1"], ["don't match 2", "MATCH ME"]),
      ).to.equal(1);
    });
    it("Non-matching strings should not match", ({ expect }) => {
      expect(compareManyStrings(["aaa", "bbb"], ["ccc", "ddd"])).to.equal(0);
    });
    it("Partial matching strings should match but not be perfect", ({ expect }) => {
      const score = compareManyStrings(["aaa", "bbb"], ["ccc", "aadd"]);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThan(1);
    });
  });
});

describe("Name Matching Algorithm", () => {
  // FS-204 Some interesting "bad data" variations on a user name
  it("Should match with user Benicio del Toro", ({ expect }) => {
    const tokenizedL2Name = tokenizeL2DataName(
      airfarePassengerL2("BENICIOX MR DELTOR"),
      BookingType.airfare,
    );
    Expect.exists(tokenizedL2Name);

    const tokenizedCenterName = tokenizeCenterUserName({
      firstName: "Benicio",
      lastName: "del Toro",
    });

    const score = compareNames(tokenizedL2Name, tokenizedCenterName);

    expect(score.tokens.level2.last, "should remove MR honorific").toEqual("deltor");
    expect(score.confidence).toBeGreaterThan(0.9);
  });

  it("Should exclude airline product codes after slash", ({ expect }) => {
    const tokenizedL2Name = tokenizeL2DataName(
      airfarePassengerL2(`SMITH/${airlineProductCodes[0]}`),
      BookingType.airfare,
    );
    Expect.exists(tokenizedL2Name);

    const tokenizedCenterName = tokenizeCenterUserName({
      firstName: "George",
      lastName: "Smith",
    });

    const score = compareNames(tokenizedL2Name, tokenizedCenterName);

    expect(score.tokens.level2.first, "should remove airline product code").toEqual("");
    // Score will never be high enough with the firstName set to an empty string
    // TODO: Fix the algorithm so we can at least match some of these
    expect(score.confidence).toBeLessThan(0.9);
  });

  it("Should exclude airline product codes before slash", ({ expect }) => {
    const tokenizedL2Name = tokenizeL2DataName(
      airfarePassengerL2(`${airlineProductCodes[0]}/SMITH`),
      BookingType.airfare,
    );
    Expect.exists(tokenizedL2Name);

    const tokenizedCenterName = tokenizeCenterUserName({
      firstName: "George",
      lastName: "Smithson",
    });

    const score = compareNames(tokenizedL2Name, tokenizedCenterName);

    expect(score.tokens.level2.first, "should remove airline product code").toEqual("");
    // Score will never be high enough with the firstName set to an empty string
    // TODO: Fix the algorithm so we can at least match some of these
    expect(score.confidence).toBeLessThan(0.9);
  });
});

describe("Traveler Matching Automation", () => {
  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    Expect.exists(user.travelArrangerOfInfo);
    vi.spyOn(Users, "getTravelArrangerUsers").mockResolvedValue(
      user.travelArrangerOfInfo.users as IUser[],
    );
    vi.spyOn(Users, "getByID_private").mockImplementation((userID, _ctx) => {
      if (userID == user.ID) {
        return Promise.resolve(user);
      }
      throw new Error(`Improper mock. Can't find user ${userID}`);
    });

    return runAfter;
  });

  describe("traveler matching name variations for airfare", () => {
    const names = [
      "OCONNELL/CHRISTOPHERM",
      "CONNELL/CHRISTOPHER",
      "CONNELL MR/CHRISTOPHER",
      "CHRISTOP/O'CONNELL",
      "O' CONNELL/CHRISTOPHER",
      "OCONNELL, CHRIS",
      "CHRIS OCONNELL",
      "CHRIS.OCONNELL",
      "CHRISOCONNELL",
      "OCONNELLCHRIS",
    ];
    for (const name of names) {
      it(`Should match ${name} with user Chris O'CONNELL`, async ({ expect, ctx }) => {
        const matchedTraveler = await matchTravelerName({
          ctx,
          spenderUserID: user.ID,
          level2Data: airfarePassengerL2(name),
          type: BookingType.airfare,
        });
        expect(matchedTraveler?.userID).to.equal("1");
      });
    }

    it("Should match with user Michael Smith (not a false duplicate)", async ({ expect, ctx }) => {
      expect(user.delegateOf).to.contain(falseDuplicateUser);
      expect(user.travelArrangerOfInfo?.users).to.contain(falseDuplicateUser);

      const matchedTraveler = await matchTravelerName({
        ctx,
        spenderUserID: user.ID,
        level2Data: airfarePassengerL2("SMITH/MICHAEL"),
        type: BookingType.airfare,
      });
      expect(matchedTraveler?.userID).to.equal(falseDuplicateUser.ID);
    });
  });

  describe("traveler matching name variations for vehicle rentals", () => {
    const names = ["LEE DANIEL", "DAN LEE", "DANLEE", "LEEDAN", "DAN/  LEE"];
    for (const name of names) {
      it(`Should match ${name} with user Dan Lee`, async ({ expect, ctx }) => {
        const matchedTraveler = await matchTravelerName({
          ctx,
          spenderUserID: user.ID,
          level2Data: vehiclePassengerL2(name),
          type: BookingType.vehicleRental,
        });
        expect(matchedTraveler?.userID).to.equal("3");
      });
    }

    const names3 = ["LEE DEAN", "LEE/PREFERRED ZONE", "ADAMS"];
    for (const name of names3) {
      it("Should not match names with a low confidence score", async ({ expect, ctx }) => {
        const matchedTraveler = await matchTravelerName({
          ctx,
          spenderUserID: user.ID,
          level2Data: vehiclePassengerL2(name),
          type: BookingType.vehicleRental,
        });
        expect(matchedTraveler?.userID).to.equal(null);
      });
    }

    it("Should be able to handle names with special characters", async ({ expect, ctx }) => {
      const matchedTraveler = await matchTravelerName({
        ctx,
        spenderUserID: user.ID,
        level2Data: vehiclePassengerL2("José Weiß"),
        type: BookingType.vehicleRental,
      });
      expect(matchedTraveler?.userID).to.equal("4");
    });

    it("Should be able to handle names special characters", async ({ expect, ctx }) => {
      const matchedTraveler = await matchTravelerName({
        ctx,
        spenderUserID: user.ID,
        level2Data: vehiclePassengerL2("Maria Rodriguez-Lopez"),
        type: BookingType.vehicleRental,
      });
      expect(matchedTraveler?.userID).to.equal("5");
    });
  });
});
