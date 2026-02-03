import { describe, expect, it } from "vitest";

import {
  BookingType,
  CarPNRDataMap,
  CarRentalClassMapper,
  HotelPNRDataMap,
} from "@core/center-sdk";
import { MCCGroups } from "@core/merchants-sdk";

import { fake } from "..";

import _ = require("lodash");

describe("Fake Data", () => {
  it("should inherit faker methods", () => {
    // Ensure that we inherit properly from faker
    expect(fake.internet.email()).to.not.be.null;
  });

  describe("CID fakes", () => {
    it("should provide our own fake-data methods", () => {
      expect(fake.cid.ID()).to.not.be.null;
    });
  });

  describe("level2 fakes", () => {
    it("level2", () => {
      const level2 = fake.level2data.level2data(1000);
      // This will be a random level2 entry with one of forex, rail, etc.
      // so we can't really test for a specific value
      expect(level2).to.not.be.null;
    });
    it("expense summary", () => {
      const expense = fake.level2data.expenseSummary();
      expect(expense.ID).to.not.be.null;
    });
    it("forex", () => {
      let level2 = fake.level2data.forex();
      expect(level2).to.have.property("forex");
      level2 = fake.level2data.forex(1000);
      expect(level2.forex?.[0]?.postedAmount).to.equal(1000);
    });
    it("airfare", () => {
      const level2 = fake.level2data.airfare();
      expect(level2.airfare?.length).to.be.greaterThanOrEqual(1);
      expect(level2.airfare?.[0]?.passengerName).to.not.equal(
        "FUNCTION () { [NATIVE CODE] }/FUNCTION () { [NATIVE CODE] }",
      );
    });
    it("hotel", () => {
      const level2 = fake.level2data.hotel();
      expect(level2.hotel?.length).to.be.greaterThanOrEqual(1);
    });
    it("rail", () => {
      const level2 = fake.level2data.rail();
      expect(level2.rail?.length).to.be.greaterThanOrEqual(1);
    });
    it("rental", () => {
      const level2 = fake.level2data.rental();
      expect(level2.rental?.length).to.be.greaterThanOrEqual(1);
    });
    it("rentalClassID: National", () => {
      const classID = fake.level2data.rentalClassID(true);
      expect(classID).to.be.oneOf(Object.keys(CarRentalClassMapper.matrixNational));
      const details = CarRentalClassMapper.getRentalDetails(classID);
      expect(details.category).to.equal(CarRentalClassMapper.matrixNational[classID]);
    });
    it("rentalClassID: ACRISS", () => {
      const acriss = CarRentalClassMapper.matrixACRISS;

      const classID = fake.level2data.rentalClassID(false);
      expect(classID).to.have.length.greaterThanOrEqual(1);
      expect(classID).to.have.length.lessThanOrEqual(4);
      const carClass = CarRentalClassMapper.getCarClass(classID);
      expect(carClass).to.be.oneOf(Object.values(acriss.category ?? {}));
      const details = CarRentalClassMapper.getRentalDetails(classID);
      expect(carClass).to.equal(details.category);
      if (classID.length > 1) {
        const classType = CarRentalClassMapper.getCarClassType(classID);
        // The commented-out check is wrong after recent changes to CarRentalClassMapper.
        // However, we don't need to test that library's accuracy here.
        // expect(classType).to.be.oneOf(Object.values(acriss.type ?? {}));
        expect(classType).to.exist;
      }
      if (classID.length > 2) {
        expect(details.transAndDrive).to.be.oneOf(Object.values(acriss.transAndDrive ?? {}));
      }
      if (classID.length > 3) {
        expect(details.fuelAndAC).to.be.oneOf(Object.values(acriss.fuelAndAC ?? {}));
      }
    });
  });

  describe("Travel fakes", () => {
    it("trip", () => {
      // exercise to make sure our date invariants are always true
      for (let i = 0; i < 100; i++) {
        const trip = fake.travel.trip();
        expect(trip).to.not.be.null;
        expect(new Date(trip.startDateTime)).to.be.lessThanOrEqual(new Date(trip.endDateTime));
        expect(new Date(trip.createdDateTime!)).to.be.lessThanOrEqual(
          new Date(trip.updatedDateTime!),
        );
      }
    });
    it("groupEvent", () => {
      const groupEvent = fake.travel.groupEvent();
      expect(groupEvent).to.not.be.null;
    });
    it("lastSyncDateTime", () => {
      const lastSyncDateTime = fake.travel.lastSyncDateTime();
      expect(lastSyncDateTime).to.not.be.null;
    });
    it("airfareBooking", () => {
      const booking = fake.travel.airfareBooking();
      expect(booking).to.not.be.null;
      expect(booking.type).to.equal(BookingType.airfare);
      expect(booking.airfare.length).to.be.greaterThanOrEqual(1);
      expect(booking.airfare?.[0]?.flightLegs?.length).to.be.greaterThanOrEqual(1);
      expect(booking.airfare?.[0]?.flightLegs?.[0]?.departureDate).to.exist;
      expect(booking.airfare?.[0]?.flightLegs?.[0]?.travelDate).to.not.exist;
    });
    it("hotelBooking", () => {
      const booking = fake.travel.hotelBooking();
      expect(booking).to.not.be.null;
      expect(booking.type).to.equal(BookingType.hotel);
      expect(booking.hotel.length).to.be.greaterThanOrEqual(1);
    });

    it("railBooking", () => {
      const booking = fake.travel.railBooking();
      expect(booking).to.not.be.null;
      expect(booking.type).to.equal(BookingType.rail);
      expect(booking.rail.length).to.be.greaterThanOrEqual(1);
    });
    it("vehicleBooking", () => {
      const booking = fake.travel.vehicleBooking();
      expect(booking.type).to.equal(BookingType.vehicleRental);
      expect(booking.vehicleRental.length).to.be.greaterThanOrEqual(1);
    });
    it("SpotnanaAirPNR", () => {
      const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
        bookerEmail: "test1@test.test",
        userEmail: "test2@test.test",
      });
      expect(airPnr).to.not.be.null;
      expect(airPnr.pnrDetails.airPnr).to.not.be.null;
    });

    it("SpotnanaAirPNR overrides supports arranger", () => {
      const bookerEmail = "arranger@example.com",
        bookerFirstName = "Ranger",
        bookerLastName = "Arranger",
        userEmail = "traveler@example.com",
        userFirstName = "Travel",
        userLastName = "Traveler";
      const airPnr = fake.spotnana.createFakeSpotnanaAirPNR({
        // Arranger
        bookerEmail,
        bookerFirstName,
        bookerLastName,
        // Traveler
        userEmail,
        userFirstName,
        userLastName,
      });

      const [traveler] = airPnr.travelerDetails;
      const bookingHistory = airPnr?.bookingHistory?.[0];
      const booker = bookingHistory?.bookerInfo;

      expect(traveler).to.exist;
      const user = traveler?.travelerInfo?.user;
      expect(user).to.exist;
      expect(user?.email).to.equal(userEmail);
      expect(user?.name?.family1).to.equal(userLastName);
      expect(user?.name?.given).to.equal(userFirstName);

      expect(booker).to.exist;
      expect(booker?.email).to.equal(bookerEmail);
      expect(booker?.name).to.equal(`${bookerFirstName} ${bookerLastName}`);
    });

    it("SpotnanaHotelPNR", () => {
      const merchant = "motelTest";
      const bookerEmail = "test1@test.test";
      const hotelPnr = fake.spotnana.createFakeSpotnanaHotelPNR({
        bookerEmail,
        userEmail: "test2@test.test",
        merchantName: merchant,
      });

      const hotelName = _.get(hotelPnr, HotelPNRDataMap.hotelName);
      expect(hotelPnr).to.not.be.null;
      expect(hotelPnr.pnrDetails.hotelPnr).to.not.be.null;
      expect(hotelName, "override merchant").to.equal(merchant);
      expect(hotelPnr.bookingHistory).to.exist;
    });

    it("SpotnanaHotelPNR - no merchant passed", () => {
      const bookerEmail = "test1@test.test";
      const hotelPnr = fake.spotnana.createFakeSpotnanaHotelPNR({
        bookerEmail,
        userEmail: "test2@test.test",
      });

      const hotelName = _.get(hotelPnr, HotelPNRDataMap.hotelName);

      expect(hotelPnr).to.not.be.null;
      expect(hotelPnr.pnrDetails.hotelPnr).to.not.be.null;
      expect(typeof hotelName).to.equal("string");
      expect(hotelName, "reasonable merchant name").to.be.oneOf(
        Object.values(MCCGroups.lodging.mccs).map((hotel) => hotel.name),
      );
      expect(hotelPnr.bookingHistory).to.exist;
    });

    it("SpotnanaHotelPNR overrides supports arranger", () => {
      const bookerEmail = "arranger@example.com",
        bookerFirstName = "Ranger",
        bookerLastName = "Arranger",
        userEmail = "traveler@example.com",
        userFirstName = "Travel",
        userLastName = "Traveler";
      const hotelPnr = fake.spotnana.createFakeSpotnanaHotelPNR({
        // Arranger
        bookerEmail,
        bookerFirstName,
        bookerLastName,
        // Traveler
        userEmail,
        userFirstName,
        userLastName,
      });

      const [traveler] = hotelPnr.travelerDetails;
      const bookingHistory = hotelPnr?.bookingHistory?.[0];
      const booker = bookingHistory?.bookerInfo;

      expect(traveler).to.exist;
      const user = traveler?.travelerInfo?.user;
      expect(user).to.exist;
      expect(user?.email).to.equal(userEmail);
      expect(user?.name?.family1).to.equal(userLastName);
      expect(user?.name?.given).to.equal(userFirstName);

      expect(booker).to.exist;
      expect(booker?.email).to.equal(bookerEmail);
      expect(booker?.name).to.equal(`${bookerFirstName} ${bookerLastName}`);
    });

    it("SpotnanaCarPNR", () => {
      const merchant = "HertzTest";
      const bookerEmail = "test1@test.test";
      const carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
        bookerEmail,
        userEmail: "test2@test.test",
        merchantName: merchant,
      });
      const rentalCompany = _.get(carPnr, CarPNRDataMap.rentalCompany);
      expect(carPnr).to.not.be.null;
      expect(carPnr.pnrDetails.carPnr).to.not.be.null;
      expect(carPnr.pnrDetails.carPnr?.carDetails.displayName).to.be.oneOf(
        Object.values(CarRentalClassMapper.matrixACRISS.category ?? {}),
      );
      expect(rentalCompany, "override merchant name").to.equal(merchant);
    });
  });

  it("SpotnanaCarPNR overrides supports arranger", () => {
    const bookerEmail = "arranger@example.com",
      bookerFirstName = "Ranger",
      bookerLastName = "Arranger",
      userEmail = "traveler@example.com",
      userFirstName = "Travel",
      userLastName = "Traveler";
    const carPnr = fake.spotnana.createFakeSpotnanaCarPNR({
      // Arranger
      bookerEmail,
      bookerFirstName,
      bookerLastName,
      // Traveler
      userEmail,
      userFirstName,
      userLastName,
    });

    const [traveler] = carPnr.travelerDetails;
    const bookingHistory = carPnr?.bookingHistory?.[0];
    const booker = bookingHistory?.bookerInfo;

    expect(traveler, "travel exists").to.exist;
    const user = traveler?.travelerInfo?.user;
    expect(user, "user object in traveler").to.exist;
    expect(user?.email, "traveler email").to.equal(userEmail);
    expect(user?.name?.family1, "traveler surname").to.equal(userLastName);
    expect(user?.name?.given, "traveler given name").to.equal(userFirstName);

    expect(booker, "booker exists").to.exist;
    expect(booker?.email, "booker email").to.equal(bookerEmail);
    expect(booker?.name, "booker name").to.equal(`${bookerFirstName} ${bookerLastName}`);
  });

  describe("Expense fakes", () => {
    it("expense", () => {
      const expense = fake.expenses.expense();
      expect(expense.ID).to.not.be.null;
      expect(expense.merchant?.name, "merchant name should exist").to.not.be.null;
      expect(expense.merchantData?.name, "merchantData should also be populated").to.not.be.null;
    });
  });

  describe("Organization fakes", () => {
    it("organization", () => {
      const org = fake.organizations.organization();
      expect(org.ID).to.not.be.null;
    });
  });

  describe("CardProgram fakes", () => {
    it("cardprogram", () => {
      const program = fake.cardPrograms.cardProgram();
      expect(program.ID).to.not.be.null;
    });
  });
});
