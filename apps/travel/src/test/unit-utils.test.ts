import { describe, expect, it } from "vitest";

import { normalizeAirfareTicket } from "../Utils";

describe("Utility methods", () => {
  it("should normalize airfare ticket number", () => {
    const code1 = "006779326763302";
    expect(normalizeAirfareTicket(code1)).to.equal(code1);
    const code2 = "00677932676330";
    expect(normalizeAirfareTicket(code2)).to.equal(code2.slice(0, -1));
    const code3 = "0067793267633";
    expect(normalizeAirfareTicket(code3)).to.equal(code3);
    const code4 = "0067793267633A";
    expect(normalizeAirfareTicket(code4)).to.equal(code4);
    const code5 = "0A0DFG677A";
    expect(normalizeAirfareTicket(code5)).to.equal(code5);
  });
});
