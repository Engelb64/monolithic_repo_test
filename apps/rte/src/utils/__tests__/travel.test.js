import showTravelMenu, { buildAddressString } from "../travel";
import { fakeUser, fakeUser2, fakeUserWithTravelMenuToggle } from "./mocks";

describe("test travel util functions", () => {
  it("should return the true if organization has a travelPartner set-up, and if toggle is on", () => {
    expect(showTravelMenu(fakeUserWithTravelMenuToggle)).toBe(true);
  });
  it("if organization is not set-up for a TMC", () => {
    expect(showTravelMenu(fakeUser)).toBe(false);
    expect(showTravelMenu(fakeUser2)).toBe(false);
  });
  it("should return a properly formatted address string", () => {
    const address = {
      address: "1000",
      address1: "NE St.",
      address2: "Apt 1",
      city: "Seattle",
      country: "US",
      postalCode: "98103",
      state: null,
    };
    expect(buildAddressString(address)).toEqual("1000 NE St. Apt 1, Seattle 98103");

    address.address = null;
    expect(buildAddressString(address)).toEqual("NE St. Apt 1, Seattle 98103");

    address.address = "1000";
    address.address2 = null;
    expect(buildAddressString(address)).toEqual("1000 NE St., Seattle 98103");
  });
});
