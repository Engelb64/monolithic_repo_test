import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  type TCadence,
  type TCadenceCycleMonthDays,
} from "@core/cards-sdk";

import { capitalize, numberToOrdinal } from "../../utils";
import { InfoItem } from "../InfoItem";

export const FrequencyInfoItem = ({ label, value }: { label: string; value?: TCadence }) => {
  if (!value) return null;

  let displayValue: string = value;
  if (value === CadenceFrequency.never) {
    displayValue = "Never resets";
  } else if (value === CadenceFrequency.daily) {
    displayValue = "Resets daily";
  } else if (CadenceCycleWeekdays[value]) {
    displayValue = `Resets weekly on ${capitalize(value)}`;
  } else if (Object.values(CadenceCycleMonthDays).includes(value as TCadenceCycleMonthDays)) {
    // TODO COR-3561: uncomment/fix after confirming this value exists in the API.
    // if (value === CadenceCycleMonthDays.lastDay) {
    //   displayValue = "Resets on the last day of the month";
    // } else {
    displayValue = `Resets monthly on the ${numberToOrdinal(Number.parseInt(value, 10))}`;
    // }
  }

  return <InfoItem label={label} value={displayValue} iconName="CalendarDays" variant="icon" />;
};
