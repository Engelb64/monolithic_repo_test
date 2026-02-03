import { BookingType, getBookingType, type IMerchant } from "@core/center-sdk";
import { allMCCs, MCCGroups, type ValidMCC } from "@core/merchants-sdk";

import type { CIDFaker } from ".";

export class Merchant {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public mcc = ({ travel }: { travel?: boolean } = {}): ValidMCC => {
    if (travel) {
      return this.fake.helpers.arrayElement([
        ...Object.keys(MCCGroups.airline.mccs),
        ...Object.keys(MCCGroups.carRentals.mccs),
        ...Object.keys(MCCGroups.lodging.mccs),
        ...Object.keys(MCCGroups.miscLodging.mccs),
      ]) as ValidMCC;
    }
    return this.fake.helpers.arrayElement(Object.keys(allMCCs)) as ValidMCC;
  };

  public merchant = ({
    searchable = true,
    mcc,
    name,
    bookingType,
    keywords,
    numMergedIDs,
  }: {
    bookingType?: BookingType;
    keywords?: string[];
    mcc?: ValidMCC;
    name?: string;
    numMergedIDs?: number;
    searchable?: boolean;
  } = {}): IMerchant => {
    let forBookingType = bookingType;
    let defaultName: string | undefined;
    if (mcc) {
      forBookingType = getBookingType(mcc);
      if (forBookingType == BookingType.none) {
        forBookingType = undefined;
      }
      defaultName = allMCCs[mcc].name;
    }
    const merchant: IMerchant = {
      ID: this.fake.cid.ID(),
      name: name ?? defaultName ?? this.fake.company.name(),
      mcc: mcc ?? null,
      notes: "",
      keywords: keywords ?? [],
      searchable,
      mergedIDs: Array.from({
        length: numMergedIDs ?? this.fake.number.int({ min: 0, max: 3 }),
      }).map(() => this.fake.cid.ID()),
    };
    if (forBookingType) {
      merchant.bookingType = forBookingType;
    }
    return merchant;
  };
}
