import * as _ from "lodash";

import { BookingDataSource, type BookingType, type IBooking } from "@core/center-sdk";
import { Time, Utils } from "@core/common";

import { BookingSource } from ".";
import type { IProjectedBooking } from "../Booking";

export class UserBookingSource extends BookingSource<BookingDataSource.user> {
  // @ts-expect-error TS2564
  public [BookingDataSource.user]: Partial<IBooking>;

  /**
   * Factory constructor that ensures ID and a few other properties are set properly.
   */

  public static create({
    type,
    orgID,
    expenseID,
    spenderUserID,
    userID,
    transaction,
  }: {
    orgID: string;
    type: BookingType;
    expenseID?: string;
    spenderUserID?: string;
    transaction?: IBooking["transaction"];
    /** traveler userID */
    userID?: string;
  }): UserBookingSource {
    return new this({
      ID: Utils.newID(),
      type,
      sourceName: BookingDataSource.user,
      orgID,
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      expenseID,
      spenderUserID,
      userID,
      [BookingDataSource.user]: {},
      transaction: transaction || {
        hasLevel2: false, // value is ignored during projection but required for IBooking interface
        isSettled: false,
      },
    });
  }

  public project(bookingID: string): IProjectedBooking {
    const booking = super.project(bookingID);
    _.assign(booking, this.user);
    return booking;
  }
}
