import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  type TCadence,
} from "@core/cards-sdk";
import { Text } from "@core/ui";

import { DayOfMonthPicker, dayOfMonthPickerOptions } from "./DayOfMonthPicker";
import { DayOfWeekPicker, dayOfWeekPickerOptions } from "./DayOfWeekPicker";
import { FrequencyPicker, frequencyPickerOptions } from "./FrequencyPicker";

const dayOfWeekPickerOptionsValues = new Set<string>(
  dayOfWeekPickerOptions.map((option) => option.value),
);
const dayOfMonthPickerOptionsValues = new Set<string>(
  dayOfMonthPickerOptions.map((option) => option.value),
);

export const CadenceInput = ({
  cadence,
  setCadence,
  isDisabled,
  disabledTooltip,
}: {
  cadence: TCadence;
  setCadence: (value: TCadence) => void;
  disabledTooltip?: string;
  isDisabled?: boolean;
}) => {
  let firstFrequencyInputValue;
  let secondFrequencyInputValue;

  if (dayOfMonthPickerOptionsValues.has(cadence)) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.monthly,
    );
    secondFrequencyInputValue = dayOfMonthPickerOptions.find((option) => option.value === cadence);
  } else if (dayOfWeekPickerOptionsValues.has(cadence)) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.weekly,
    );
    secondFrequencyInputValue = dayOfWeekPickerOptions.find((option) => option.value === cadence);
  } else if (cadence === CadenceFrequency.daily) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.daily,
    );
  } else if (cadence === CadenceFrequency.never) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.never,
    );
  }

  const onAnyFrequencyInputChange = (newValue) => {
    if (newValue.value === CadenceFrequency.monthly) {
      setCadence(CadenceCycleMonthDays[1]);
    } else if (newValue.value === CadenceFrequency.weekly) {
      setCadence(CadenceCycleWeekdays.monday);
    } else {
      setCadence(newValue.value);
    }
  };

  return (
    <div className="flex gap-4">
      <div className="w-[16rem]">
        <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
          Frequency *
        </Text>
        <FrequencyPicker
          onChange={onAnyFrequencyInputChange}
          value={firstFrequencyInputValue}
          isDisabled={isDisabled}
          disabledTooltip={disabledTooltip}
        />
      </div>
      {firstFrequencyInputValue?.value === "monthly" && (
        <div className="w-[16rem]">
          <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
            Day of the month *
          </Text>
          <DayOfMonthPicker
            onChange={onAnyFrequencyInputChange}
            value={secondFrequencyInputValue}
            isDisabled={isDisabled}
            disabledTooltip={disabledTooltip}
          />
        </div>
      )}
      {firstFrequencyInputValue?.value === "weekly" && (
        <div className="w-[16rem]">
          <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
            Day of the week *
          </Text>
          <DayOfWeekPicker
            onChange={onAnyFrequencyInputChange}
            value={secondFrequencyInputValue}
            isDisabled={isDisabled}
            disabledTooltip={disabledTooltip}
          />
        </div>
      )}
    </div>
  );
};
