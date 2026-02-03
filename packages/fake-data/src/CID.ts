import { DateTime } from "luxon";

import type { CIDFaker } from ".";

export class CID {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public ID = (): string => {
    return this.fake.string.uuid();
  };

  public comdataTime = (_datetime?: Date): string => {
    const datetime = _datetime ?? (this.fake.date.anytime() as Date);
    return DateTime.fromJSDate(datetime).toFormat("yyyy-MM-dd HH:mm:ss");
  };
}
