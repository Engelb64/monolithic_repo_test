import { describe, expect, it } from "vitest";

import { BookingType, getBookingType, isAirfare, isHotel, isVehicleRental } from "../travel";

describe("MerchantCategoryCode", () => {
  it("should have a collection of useful functions", () => {
    expect(getBookingType).to.be.a("function");
    expect(isAirfare).to.be.a("function");
    expect(isHotel).to.be.a("function");
    expect(isVehicleRental).to.be.a("function");
  });

  it("should identify airfare MCC codes", () => {
    // United
    expect(getBookingType("3000")).to.be.equal(BookingType.airfare);
    // American
    expect(getBookingType("3001")).to.be.equal(BookingType.airfare);
    // SW
    expect(getBookingType("3066")).to.be.equal(BookingType.airfare);
  });

  it("should identify hotel MCC codes", () => {
    // Holiday Inn
    expect(getBookingType("3501")).to.be.equal(BookingType.hotel);
    // Marriott
    expect(getBookingType("3509")).to.be.equal(BookingType.hotel);
    // Hilton
    expect(getBookingType("3504")).to.be.equal(BookingType.hotel);
  });

  it("should identify vehicle rental MCC codes", () => {
    // Hertz
    expect(getBookingType("3357")).to.be.equal(BookingType.vehicleRental);
    // Budget
    expect(getBookingType("3366")).to.be.equal(BookingType.vehicleRental);
    // ALAMO RENTACAR
    expect(getBookingType("3387")).to.be.equal(BookingType.vehicleRental);
  });

  it("should identify misc MCC codes", () => {
    // Hertz
    expect(getBookingType("7210")).to.be.equal(BookingType.misc);
    // Budget
    expect(getBookingType("7211")).to.be.equal(BookingType.misc);
    // ALAMO RENTACAR
    expect(getBookingType("7216")).to.be.equal(BookingType.misc);
  });
});
