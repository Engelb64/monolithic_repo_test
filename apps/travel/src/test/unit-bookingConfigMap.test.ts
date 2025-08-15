import { describe, it } from "vitest";

import { BookingDataSource, BookingType } from "@core/center-sdk";
import { Time } from "@core/common";
import { fake } from "@core/fake-data";

import { allowedTypeOverridesForUnknown, Booking } from "../Booking";
import { defaultPriorityMap } from "../BookingConfigMap";
import { BookingProjector } from "../BookingProjector";
import { BookingSource, Level2BookingSource } from "../bookingSource";

describe("BookingConfigMap", () => {
  it("should have the expected default priority map", ({ expect }) => {
    expect(defaultPriorityMap).to.deep.equal([
      BookingDataSource.user,
      BookingDataSource.spotnana,
      BookingDataSource.amadeus,
      BookingDataSource.level2,
    ]);
  });

  it("should map airfare booking by priority", ({ expect }) => {
    // Build ourselves a fake Booking and sources
    const fakeAirfare = fake.level2data.expenseSummary();
    fakeAirfare.level2Data = fake.level2data.airfare();
    const level2Source = BookingSource.fromJSON({
      ID: fake.cid.ID(),
      type: BookingType.airfare,
      orgID: fake.cid.ID(),
      sourceName: BookingDataSource.level2,
      level2: fakeAirfare,
      transaction: { hasLevel2: true },
    });

    const userSource = BookingSource.fromJSON({
      ID: fake.cid.ID(),
      type: BookingType.airfare,
      orgID: fake.cid.ID(),
      user: {
        airfare: [
          {
            passengerName: "UserPassengerName",
            ticketNumber: "UserTicketNumber",
          },
        ],
      },
      sourceName: BookingDataSource.user,
    });
    const booking = Booking.createFromJson({
      ID: fake.cid.ID(),
      type: BookingType.airfare,
      orgID: fake.cid.ID(),
      sourceIDs: [
        // Commented out for now because the tests don't need them (yet?)
        // {
        // 	sourceID: { ID: level2Source.ID, orgID: level2Source.orgID },
        // 	sourceName: level2Source.sourceName,
        // 	locked: true,
        // },
        // {
        // 	sourceID: { ID: userSource.ID, orgID: userSource.orgID },
        // 	sourceName: userSource.sourceName,
        // 	locked: true,
        // },
      ],
    });

    const projector = new BookingProjector(booking, [level2Source, userSource]);

    const projected = projector.project();
    expect(projected).to.exist;
    expect(booking.transaction.hasLevel2).to.be.true;

    // @ts-expect-error TS18047
    expect(projected.airfare[0].passengerName, "user overrules level2").to.equal(
      // @ts-expect-error TS18048
      userSource.user.airfare[0].passengerName,
    );
    expect(
      // @ts-expect-error TS18047
      projected.airfare[0].customerCode,
      "level2 maps if no higher priority values exist",
    ).to.equal(
      // @ts-expect-error TS18048
      level2Source.level2.level2Data.airfare[0].customerCode,
    );
  });

  it("should map booking type by priority", ({ expect }) => {
    // Build ourselves a fake Booking and sources
    const fakeAirfare = fake.level2data.expenseSummary();
    fakeAirfare.level2Data = fake.level2data.airfare();
    const level2Source = BookingSource.fromJSON({
      ID: fake.cid.ID(),
      type: BookingType.airfare,
      orgID: fake.cid.ID(),
      sourceName: BookingDataSource.level2,
      level2: fakeAirfare,
      transaction: { hasLevel2: true },
    });

    const userSource = BookingSource.fromJSON({
      ID: fake.cid.ID(),
      type: BookingType.airfare,
      orgID: fake.cid.ID(),
      user: {
        airfare: [
          {
            passengerName: "UserPassengerName",
            ticketNumber: "UserTicketNumber",
          },
        ],
      },
      sourceName: BookingDataSource.user,
    });
    const booking = Booking.createFromJson({
      ID: fake.cid.ID(),
      type: BookingType.unknown,
      orgID: fake.cid.ID(),
      sourceIDs: [
        // Commented out for now because the tests don't need them (yet?)
        // {
        // 	sourceID: { ID: level2Source.ID, orgID: level2Source.orgID },
        // 	sourceName: level2Source.sourceName,
        // 	locked: true,
        // },
        // {
        // 	sourceID: { ID: userSource.ID, orgID: userSource.orgID },
        // 	sourceName: userSource.sourceName,
        // 	locked: true,
        // },
      ],
    });

    const projector = new BookingProjector(booking, [level2Source, userSource]);

    const projected = projector.project();
    expect(projected).to.exist;
    expect(booking.transaction.hasLevel2).to.be.true;

    // @ts-expect-error TS18047
    expect(projected.type, "user overrules level2 even for type").to.equal(BookingType.airfare);
  });

  describe("Project hotel booking", () => {
    it("should project level2 data", ({ expect }) => {
      const booking = Booking.createFromJson({
        ID: fake.cid.ID(),
        type: BookingType.hotel,
        orgID: fake.cid.ID(),
        sourceIDs: [],
      });
      const fakeHotel = fake.level2data.expenseSummary();
      fakeHotel.level2Data = fake.level2data.hotel();
      const level2Source = BookingSource.fromJSON({
        ID: fake.cid.ID(),
        type: BookingType.hotel,
        orgID: fake.cid.ID(),
        sourceName: BookingDataSource.level2,
        level2: Level2BookingSource.normalizeLevel2Data(fakeHotel),
        transaction: { hasLevel2: true },
      });

      const projector = new BookingProjector(booking, [level2Source]);

      const projected = projector.project();
      expect(projected).to.exist;
      expect(booking.transaction.hasLevel2).to.be.true;
      // @ts-expect-error TS18047
      expect(projected.hotel).to.exist;
      const [hotel] = fakeHotel.level2Data.hotel!;
      const {
        folioName,
        // arrivalDate,
        // departureDate,
        customerServiceNumber,
        propertyPhoneNumber,
        roomRate,
        roomTax,
      } = hotel!;
      // Just date
      const arrivalDate = Time.normalizeDate(hotel!.arrivalDate!);
      const departureDate = Time.normalizeDate(hotel!.departureDate!);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].folioName, "folioName").to.equal(folioName);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].arrivalDate, "arrivalDate").to.equal(arrivalDate);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].departureDate, "departureDate").to.equal(departureDate);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].checkInDate, "checkInDate").to.equal(arrivalDate);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].checkOutDate, "checkOutDate").to.equal(departureDate);
      // TODO: see if we can project time from L2
      // @ts-expect-error TS18047
      expect(projected.hotel[0].checkInTime, "checkInTime").to.equal(null);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].checkOutTime, "checkOutTime").to.equal(null);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].customerServiceNumber, "customerServiceNumber").to.equal(
        customerServiceNumber,
      );
      // @ts-expect-error TS18047
      expect(projected.hotel[0].propertyPhoneNumber, "propertyPhoneNumber").to.equal(
        propertyPhoneNumber,
      );
      // @ts-expect-error TS18047
      expect(projected.hotel[0].roomRate, "roomRate").to.equal(roomRate);
      // @ts-expect-error TS18047
      expect(projected.hotel[0].roomTax, "roomTax").to.equal(roomTax);
    });
  });

  describe("project booking allowedTypes", () => {
    it("should project level2 airfare type", ({ expect }) => {
      // Build ourselves some very minimal test objects
      const level2Source = BookingSource.fromJSON({
        type: BookingType.airfare,
        sourceName: BookingDataSource.level2,
      } as any);
      const booking = Booking.createFromJson({});

      const projector = new BookingProjector(booking, [level2Source]);
      const projected = projector.project();
      expect(projected).to.exist;

      const expected = [BookingType.airfare, BookingType.none];
      // @ts-expect-error TS18047
      expect(projected.type).to.equal(BookingType.airfare);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.lengthOf(expected.length);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.members(expected);
    });
    it("should project level2 unknown type with user override", ({ expect }) => {
      // Build ourselves some very minimal test objects
      const level2Source = BookingSource.fromJSON({
        type: BookingType.unknown,
        sourceName: BookingDataSource.level2,
      } as any);
      const userSource = BookingSource.fromJSON({
        type: BookingType.airfare,
        sourceName: BookingDataSource.user,
      } as any);
      const booking = Booking.createFromJson({});

      const projector = new BookingProjector(booking, [level2Source, userSource]);
      const projected = projector.project();
      expect(projected).to.exist;

      const expected = [BookingType.none, BookingType.unknown, ...allowedTypeOverridesForUnknown];
      // @ts-expect-error TS18047
      expect(projected.type).to.equal(userSource.type);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.lengthOf(expected.length);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.members(expected);
    });
    it("should project tmc type and override unknown", ({ expect }) => {
      // Build ourselves some very minimal test objects
      const level2Source = BookingSource.fromJSON({
        type: BookingType.unknown,
        sourceName: BookingDataSource.level2,
      } as any);
      const tmcSource = BookingSource.fromJSON({
        type: BookingType.airfare,
        sourceName: BookingDataSource.spotnana,
      } as any);
      const userSource = BookingSource.fromJSON({
        type: BookingType.none,
        sourceName: BookingDataSource.user,
      } as any);
      const booking = Booking.createFromJson({});

      const projector = new BookingProjector(booking, [level2Source, tmcSource, userSource]);
      const projected = projector.project();
      expect(projected).to.exist;

      // A TMC source should be able to mark as "this is not a booking" if not locked
      const expected = [BookingType.airfare, BookingType.none];
      // @ts-expect-error TS18047
      expect(projected.type).to.equal(tmcSource.type);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.lengthOf(expected.length);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.members(expected);
    });

    it("should project tmc type and override unknown and none", ({ expect }) => {
      const expenseID = fake.cid.ID();
      // Build ourselves some very minimal test objects
      const level2Source = BookingSource.fromJSON({
        type: BookingType.unknown,
        sourceName: BookingDataSource.level2,
        expenseID,
      } as any);
      const tmcSource = BookingSource.fromJSON({
        type: BookingType.airfare,
        sourceName: BookingDataSource.spotnana,
        expenseID,
      } as any);
      const userSource = BookingSource.fromJSON({
        type: BookingType.none,
        sourceName: BookingDataSource.user,
        expenseID,
      } as any);
      const booking = Booking.createFromJson({
        ID: fake.cid.ID(),
        type: BookingType.unknown,
        orgID: fake.cid.ID(),
        sourceIDs: [
          {
            sourceID: { ID: tmcSource.ID, orgID: tmcSource.orgID },
            sourceName: tmcSource.sourceName,
            locked: true,
          },
        ],
        tmc: {
          hasTMC: true,
          isLocked: true,
        },
      });

      const projector = new BookingProjector(booking, [level2Source, tmcSource, userSource]);
      const projected = projector.project();
      expect(projected).to.exist;

      // A locked TMC source should override everything to the point of disallowing "not a booking"
      const expected = [BookingType.airfare];
      // @ts-expect-error TS18047
      expect(projected.type).to.equal(tmcSource.type);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.lengthOf(expected.length);
      // @ts-expect-error TS18047
      expect(projected.allowedTypes).to.have.members(expected);
    });
  });
});
