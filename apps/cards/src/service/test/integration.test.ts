import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { CardStatus, type ICard, type ICardEntry } from "@core/cards-sdk";
import { type IPaginatedResponse, type IUserExternal } from "@core/common";
import {
  authTestUser,
  Cards,
  Expect,
  getAuthToken,
  Mocks,
  Organizations,
  TestCredentials,
  testLog,
  Users,
} from "@core/test-utils";

import { CardResponseValidator } from "../Validators";

const environment = "stage";

const ctx = Mocks.getMockContext({
  useLogger: true,
  service: "card-tests",
  params: {
    IsIntegrationTest: true,
  },
  overrideEnv: environment,
});

const validateCardReturnFormat = (card: ICard) => {
  const validator = new CardResponseValidator();
  void validator.validate(card);
};

describe("Cards 3.0", { timeout: 45000, retry: 2, sequential: true }, () => {
  let fmToken: string;
  let spToken: string;
  let fm: IUserExternal;
  let sp: IUserExternal;
  let spFromFM: IUserExternal;

  beforeAll(async () => {
    fmToken = await getAuthToken(ctx, TestCredentials.stageCredit.FM);
    spToken = await getAuthToken(ctx, TestCredentials.stageCredit.SP);
  }, 30000);

  it("should get FM user", async () => {
    const body = await Users.getMe(environment, "v3.0", fmToken);
    fm = body;
    Expect.exists(fm.firstName);
    Expect.exists(fm.lastName);

    testLog(`FM user: ${fm.firstName} ${fm.lastName} found`);
  });

  it("should get SP user", async () => {
    const body = await Users.getMe(environment, "v3.0", spToken);
    sp = body;
    Expect.exists(sp.firstName);
    Expect.exists(sp.lastName);

    testLog(`SP user: ${sp.firstName} ${sp.lastName} found`);
  });

  it("should get SP user as FM", async () => {
    const spCreds = await authTestUser(ctx, TestCredentials.stageCredit.SP);
    const body = await Users.getByLoginID(environment, "v3.0", spCreds.loginID, fmToken);

    spFromFM = body;
    Expect.exists(spFromFM.firstName);
    Expect.exists(spFromFM.lastName);
  });

  // fails in cloud too
  it("should fail to get a card", { skip: true }, async () => {
    const cards = new Cards(environment, "v3.0", fmToken);
    const response = await cards.getCard("wrong-id");
    Expect.axiosResponse(response, 404);
  });

  let v3CardSP: ICard;
  let v3Card: ICard;
  it(
    "should order a new card v3.0",
    {
      // FIXME: why are we skipping this?
      skip: true,
    },
    async () => {
      const programs = await Organizations.getCardPrograms(environment, "v3.0", fm.orgID, fmToken);
      const program = programs.find((item) => item[fmToken] === "0200");
      Expect.exists(program);

      const cards = new Cards(environment, "v3.0", fmToken);
      const response = await cards.orderCard(spFromFM.ID, program.ID, sp.orgID);
      Expect.axiosResponse(response, 200);
      v3Card = response.data;
      validateCardReturnFormat(v3Card);
    },
  );

  it(
    "should activate the new card v3.0",
    {
      // FIXME: why are we skipping this?
      skip: true,
    },
    async () => {
      const cards = new Cards(environment, "v3.0", fmToken);

      const response = await cards.activateCard(spFromFM, v3Card.last4, v3Card.ID);
      Expect.axiosNoContent(response);
    },
  );

  it(
    "should get all v3.0 cards as CR",
    {
      // We do not currently want to check this (especially since the creds are out of date)
      skip: true,
    },
    async () => {
      const crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
      const cards = new Cards(environment, "v3.0", crToken);
      const response = await cards.getCardsByOrgID([], fm.orgID);
      Expect.axiosSuccess<{ items: unknown[] }>(response);
      expect(response.data.items).to.have.length.above(0);
      testLog(`card count: ${response.data.items.length}`);
    },
  );

  it("should get the v3.0 card(s) as SP", async () => {
    const service = new Cards(environment, "v3.0", spToken);
    const response = await service.getCardsMe();
    Expect.axiosSuccess<IPaginatedResponse<ICard>>(response);

    expect(_.isObject(response.data)).to.be.true;

    v3CardSP = _.find(response.data.items, (item: ICard): boolean => {
      return item.statusCode != CardStatus.Closed;
    })!;

    Expect.exists(v3CardSP);
    validateCardReturnFormat(v3CardSP);
  });

  it("should get the v3.0 card as FM", async () => {
    const cards = new Cards(environment, "v3.0", fmToken);
    const ids: string[] = _.map(spFromFM.cards, "ID");

    const response = await cards.getCards(ids);
    Expect.axiosSuccess<IPaginatedResponse<ICardEntry>>(response);
    v3Card = response.data.items.find(
      (item) => item.statusCode != CardStatus.Closed,
    ) as unknown as ICard;
    validateCardReturnFormat(v3Card);
    testLog(`card: ${v3Card.cardReferenceID} status: ${v3Card.statusCode}`);
  });

  it("should get all v3.0 cards as FM", async () => {
    const cards = new Cards(environment, "v3.0", fmToken);

    const response = await cards.getCards([]);
    Expect.axiosSuccess<IPaginatedResponse<unknown>>(response);
    expect(response.data.items).to.have.length.above(0);
    testLog(`card count: ${response.data.items.length}`);
  });

  it("should get subset of v3.0 cards as FM", async () => {
    const cards = new Cards(environment, "v3.0", fmToken);

    const response = await cards.getCards([v3Card.ID]);
    Expect.axiosSuccess<IPaginatedResponse<unknown>>(response);
    expect(response.data.items).to.have.lengthOf(1);
  });

  it("should change pin on card v3.0", { skip: true }, async () => {
    const cards = new Cards(environment, "v3.0", fmToken);

    const response = await cards.setPin(spFromFM, v3Card.ID);
    Expect.axiosNoContent(response);
  });

  // fails in cloud
  //let v3GetCard: center-sdk#ICard;
  it("should get card v3.0 status from i2c", { skip: true }, async () => {
    const cards = new Cards(environment, "v3.0", fmToken);
    const response = await cards.getCardStatus(v3Card.ID);
    Expect.axiosSuccess<{ statusCode: string }>(response);
    const { statusCode } = response.data;
    expect(_.isString(statusCode)).to.be.true;
    expect([
      "IssuedInactive",
      "Open",
      "Lost",
      "Stolen",
      "NoWithdrawals",
      "Closed",
      "LostCardNotCaptures",
      "StolenCardNotCaptured",
      "Inactive",
      "Reissued",
      "FraudBlocked",
    ]).to.include(statusCode);
  });

  it("should get card v3.0 status", async () => {
    const cards = new Cards(environment, "v3.0", fmToken);

    const response = await cards.getCard(v3Card.ID);
    Expect.axiosSuccess<{ cardReferenceID: string; statusCode: string }>(response);
    testLog(`card: ${response.data.cardReferenceID} status: ${response.data.statusCode}`);
  });

  it("should set card v3.0 status to Inactive", async () => {
    if (v3Card.statusCode == CardStatus.Inactive) {
      testLog("not setting status - card already inactive");
      return;
    }
    const cards = new Cards(environment, "v3.0", fmToken);
    const response = await cards.setCardStatus(v3Card.ID, CardStatus.Inactive);
    Expect.axiosNoContent(response);

    // now verify it was set
    const response2 = await cards.getCard(v3Card.ID);
    Expect.axiosSuccess<{ cardReferenceID: string; statusCode: string }>(response2);
    testLog(`card: ${response2.data.cardReferenceID} status: ${response2.data.statusCode}`);
    expect(response2.data.statusCode).to.equal(CardStatus.Inactive);
  });

  it("should restore card v3.0 status", async () => {
    const cards = new Cards(environment, "v3.0", fmToken);

    const response = await cards.setCardStatus(v3Card.ID, CardStatus.Open);
    Expect.axiosNoContent(response);

    // now verify it was set
    const response2 = await cards.getCard(v3Card.ID);
    Expect.axiosSuccess<{ cardReferenceID: string; statusCode: string }>(response2);
    testLog(`card: ${response2.data.cardReferenceID} status: ${response2.data.statusCode}`);
    expect(response2.data.statusCode).to.equal(CardStatus.Open);
  });

  it(
    "should set card v3.0 limit",
    {
      //https://getcenter.slack.com/archives/C067TRRM5JR/p1757609895105359?thread_ts=1757602225.726419&cid=C067TRRM5JR
      //Serhii notes: Integration tests unfortunately test already merged and deployed code. Feel free to skip failing tests, I'll see why they are failing later
      skip: true,
    },
    async () => {
      const cards = new Cards(environment, "v3.0", fmToken);

      const response = await cards.setCardLimit(v3Card.ID, 3300);
      Expect.axiosSuccess(response);

      // now verify it was set
      const response2 = await cards.getCard(v3Card.ID);
      Expect.axiosSuccess<{ cardReferenceID: string; limit: number }>(response2);
      testLog(`card: ${response2.data.cardReferenceID} limit: ${response2.data.limit}`);
      expect(response2.data.limit).to.equal(3300);
    },
  );

  it(
    "should get card spent and limit (as SP)",
    {
      //https://getcenter.slack.com/archives/C067TRRM5JR/p1757609895105359?thread_ts=1757602225.726419&cid=C067TRRM5JR
      //Serhii notes: Integration tests unfortunately test already merged and deployed code. Feel free to skip failing tests, I'll see why they are failing later
      skip: true,
    },
    async () => {
      const cards = new Cards(environment, "v3.0", spToken);

      const response = await cards.getCardSpent(v3CardSP.ID);
      Expect.axiosSuccess<{ limit: number; spent: number }>(response);

      // TODO: Enable when GetCardSpent works
      testLog(
        `card ${v3CardSP.cardReferenceID} spent: ${response.data.spent} on limit: ${response.data.limit}`,
      );
      expect(response.data.limit).to.equal(3300);
      //expect(body.spent).to.equal(314);		// hard coded
    },
  );

  // // this endpoint is deprecated - returned values are ignored outside of balance and limit
  it("should get card activity", { skip: true }, async () => {
    const cards = new Cards(environment, "v3.0", spToken);

    const response = await cards.getActivity(v3CardSP.ID, false);
    Expect.axiosSuccess(response);
    Expect.validContextSchema(response.data, ctx, "PaginatedCardActivity");
  });

  it(
    "should get card activity paging",
    {
      timeout: 20000,
      //https://getcenter.slack.com/archives/C067TRRM5JR/p1757609895105359?thread_ts=1757602225.726419&cid=C067TRRM5JR
      //Serhii notes: Integration tests unfortunately test already merged and deployed code. Feel free to skip failing tests, I'll see why they are failing later
      skip: true,
    },
    async () => {
      const limit = 4;
      let offset: string | null = null;
      let queryParams = "";
      const byID = {};
      const responses = {};
      let activity: unknown[] = [];
      let finished = false;
      let page = 0;

      let lastOffset: string | null = "not an offset";

      const getParams = () => {
        let q = `limit=${limit}`;
        if (offset) {
          q += `&offset=${offset}`;
        }
        return q;
      };

      do {
        expect(offset != lastOffset).to.be.true;
        lastOffset = offset;

        queryParams = getParams();
        const service = new Cards(environment, "v3.0", spToken);
        const response = await service.getActivityQuery(v3CardSP.ID, queryParams);
        Expect.axiosSuccess<IPaginatedResponse<{ ID: string }>>(response);

        expect(response.data.items).to.have.length.at.most(limit);
        const { pagination, items } = response.data;
        const { offset: offsetResp } = pagination;

        responses[page] = items;
        activity = [...activity, ...items];

        _.each(items, (item) => {
          if (byID[item.ID]) {
            testLog("same id arriving multiple times: " + item.ID);
          }
          byID[item.ID] = item;
        });

        offset = offsetResp;

        finished = _.isEmpty(items) || !offset;

        page += 1;
      } while (!finished);

      testLog(`finished pagination with ${page} pages containing ${activity.length} items`);
      const uniqueItems = _.uniqBy(activity, "ID");
      expect(uniqueItems.length == activity.length).to.be.true;
    },
  );
});
