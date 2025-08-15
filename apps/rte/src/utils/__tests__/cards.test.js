import { getActiveCards, getPrimaryCard, isNameValid } from "../cards";
import { mockCardsScene1, mockCardsScene2, mockCardsScene3 } from "./mocks";

describe("Comdata Customer Card Name", () => {
  it("checks if name has valid characters", () => {
    expect(isNameValid("X Æ Xii")).toBe(true);
    expect(isNameValid("John the 5th")).toBe(true);
    expect(isNameValid("Jack & Jill")).toBe(true);
    expect(isNameValid("    ")).toBe(true);
    expect(isNameValid("Éowyn")).toBe(true);
    expect(isNameValid("Yo-Yo Ma")).toBe(false);
    expect(isNameValid("O'Connor")).toBe(false);
  });
});

describe("utils/cards", () => {
  it("getPrimaryCard - with confirmed card", () => {
    expect(getPrimaryCard(mockCardsScene1).ID).toBe("d586a25a885b");
  });
  it("getActiveCards - with confirmed card", () => {
    expect(getActiveCards(mockCardsScene1).length).toBe(1);
    expect(getActiveCards(mockCardsScene1)[0].ID).toBe("d586a25a885b");
  });
  it("getPrimaryCard - with card being provisioned", () => {
    expect(getPrimaryCard(mockCardsScene2).ID).toBe("b1878588e61d");
  });
  it("getActiveCards - with card being provisioned", () => {
    expect(getActiveCards(mockCardsScene2).length).toBe(1);
    expect(getActiveCards(mockCardsScene2)[0].ID).toBe("b1878588e61d");
  });
  it("getPrimaryCard - with locked reissued card", () => {
    expect(getPrimaryCard(mockCardsScene3).ID).toBe("b1878588e61d");
  });
  it("getActiveCards - with locked reissued card", () => {
    expect(getActiveCards(mockCardsScene3).length).toBe(1);
    expect(getActiveCards(mockCardsScene3)[0].ID).toBe("b1878588e61d");
  });
});
