import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  CardBehavior,
  type TCadence,
} from "@core/cards-sdk";
import { Input, Switch, Text } from "@core/ui";

import { CardLimitInput } from "./CardLimitInput";
import { DayOfMonthPicker, dayOfMonthPickerOptions } from "./DayOfMonthPicker";
import { DayOfWeekPicker, dayOfWeekPickerOptions } from "./DayOfWeekPicker";
import { FrequencyPicker, frequencyPickerOptions } from "./FrequencyPicker";

const dayOfWeekPickerOptionsValues = new Set<string>(
  dayOfWeekPickerOptions.map((option) => option.value),
);
const dayOfMonthPickerOptionsValues = new Set<string>(
  dayOfMonthPickerOptions.map((option) => option.value),
);

const InputWrapper = ({ title, children }) => {
  return (
    <div className="flex justify-between">
      <Text variant="medium" color="text-500" weight="bold" className="self-center">
        {title}
      </Text>
      <div className="w-[16.3rem]">{children}</div>
    </div>
  );
};

const CardControlsStep = ({
  isResetFrequencyControlsOpen,
  setIsResetFrequencyControlsOpen,
  isCardLimitControlsOpen,
  setIsCardLimitControlsOpen,
  cardBehavior,
  setTemplateName,
  setTemplateDescription,
  setFrequency,
  setTotalCardLimit,
  setMaxDailyLimit,
  setSingleTransactionLimit,
  totalCardLimit,
  maxDailyLimit,
  singleTransactionLimit,
  errors,
  frequency,
  isEditMode,
  templateDescription,
}: {
  cardBehavior: string;
  errors: {
    maxDailyLimit?: string;
    singleTransactionLimit?: string;
    title?: string;
    totalCardLimit?: string;
  };
  frequency: string;
  isCardLimitControlsOpen: boolean;
  isResetFrequencyControlsOpen: boolean;
  maxDailyLimit: number | undefined;
  setFrequency: (value: TCadence) => void;
  setIsCardLimitControlsOpen: (value: boolean) => void;
  setIsResetFrequencyControlsOpen: (value: boolean) => void;
  setMaxDailyLimit: (value: number | undefined) => void;
  setSingleTransactionLimit: (value: number | undefined) => void;
  setTemplateDescription: (value: string) => void;
  setTotalCardLimit: (value: number | undefined) => void;
  singleTransactionLimit: number | undefined;
  totalCardLimit: number | undefined;
  isEditMode?: boolean;
  setTemplateName?: (value: string) => void;
  templateDescription?: string;
}) => {
  let firstFrequencyInputValue;
  let secondFrequencyInputValue;

  if (dayOfMonthPickerOptionsValues.has(frequency)) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.monthly,
    );
    secondFrequencyInputValue = dayOfMonthPickerOptions.find(
      (option) => option.value === frequency,
    );
  } else if (dayOfWeekPickerOptionsValues.has(frequency)) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.weekly,
    );
    secondFrequencyInputValue = dayOfWeekPickerOptions.find((option) => option.value === frequency);
  } else if (frequency === CadenceFrequency.daily) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.daily,
    );
  } else if (frequency === CadenceFrequency.never) {
    firstFrequencyInputValue = frequencyPickerOptions.find(
      (option) => option.value === CadenceFrequency.never,
    );
  }

  const onAnyFrequencyInputChange = (newValue) => {
    if (newValue.value === CadenceFrequency.monthly) {
      setFrequency(CadenceCycleMonthDays[1]);
    } else if (newValue.value === CadenceFrequency.weekly) {
      setFrequency(CadenceCycleWeekdays.monday);
    } else {
      setFrequency(newValue.value);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-lg border-[1px] border-solid border-neutrals-200 bg-neutrals-100 p-4">
        {!isEditMode && (
          <div>
            <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
              Template name *
            </Text>
            <Input
              placeholder="Template name"
              className="w-[16.3rem]"
              onChange={(e) => setTemplateName!(e.target.value)}
              error={errors.title}
            />
          </div>
        )}
        <div>
          <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
            Description
          </Text>
          <Input
            placeholder="Describe what this template will be used for"
            onChange={(e) => setTemplateDescription(e.target.value)}
            value={templateDescription}
          />
        </div>
      </div>
      <div className="flex flex-col gap-4 rounded-lg border-[1px] border-solid border-neutrals-200 bg-neutrals-100 p-4">
        {cardBehavior === CardBehavior.customCycle && (
          <>
            <div className="flex justify-between">
              <Text variant="body" color="text-500" weight="bold">
                Reset frequency
              </Text>
              <Switch
                onCheckedChange={(value) => setIsResetFrequencyControlsOpen(value)}
                checked={isResetFrequencyControlsOpen}
              />
            </div>
            {isResetFrequencyControlsOpen ? (
              <>
                <div className="flex gap-4">
                  <div className="w-[16.3rem]">
                    <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
                      Frequency *
                    </Text>
                    <FrequencyPicker
                      onChange={onAnyFrequencyInputChange}
                      value={firstFrequencyInputValue}
                    />
                  </div>
                  {firstFrequencyInputValue?.value === "monthly" && (
                    <div className="w-[16.3rem]">
                      <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
                        Day of the month *
                      </Text>
                      <DayOfMonthPicker
                        onChange={onAnyFrequencyInputChange}
                        value={secondFrequencyInputValue}
                      />
                    </div>
                  )}
                  {firstFrequencyInputValue?.value === "weekly" && (
                    <div className="w-[16.3rem]">
                      <Text variant="subtext" color="text-500" weight="bold" className="mb-1">
                        Day of the week *
                      </Text>
                      <DayOfWeekPicker
                        onChange={onAnyFrequencyInputChange}
                        value={secondFrequencyInputValue}
                      />
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2 rounded-lg border-[1px] border-solid border-neutrals-200 p-4">
                  <div className="flex justify-between">
                    <Text variant="body" color="text-500" weight="bold">
                      Card limit
                    </Text>
                    <Switch
                      onCheckedChange={(value) => setIsCardLimitControlsOpen(value)}
                      checked={isCardLimitControlsOpen}
                    />
                  </div>
                  {isCardLimitControlsOpen ? (
                    <>
                      <InputWrapper title="Total card limit *">
                        <CardLimitInput
                          placeholder="Add amount"
                          onChange={setTotalCardLimit}
                          value={totalCardLimit}
                          error={errors.totalCardLimit}
                        />
                      </InputWrapper>
                      <InputWrapper title="Max daily limit">
                        <CardLimitInput
                          placeholder="Add amount"
                          onChange={setMaxDailyLimit}
                          value={maxDailyLimit}
                          error={errors.maxDailyLimit}
                          isDisabled={frequency === "daily"}
                          disabledTooltip="A max daily limit cannot be set when the Template’s reset frequency is Daily."
                        />
                      </InputWrapper>
                      <InputWrapper title="Single transaction limit">
                        <CardLimitInput
                          placeholder="Add amount"
                          onChange={setSingleTransactionLimit}
                          value={singleTransactionLimit}
                          error={errors.singleTransactionLimit}
                        />
                      </InputWrapper>
                    </>
                  ) : (
                    <Text variant="body" color="text-500">
                      This template will not include card limits.
                    </Text>
                  )}
                </div>
              </>
            ) : (
              <Text variant="body" color="text-500">
                This template will not include a reset frequency or card limit.
              </Text>
            )}
          </>
        )}
        {cardBehavior === CardBehavior.singleTransaction && (
          <>
            <div className="flex justify-between">
              <Text variant="body" color="text-500" weight="bold">
                Card limit
              </Text>
              <Switch
                onCheckedChange={(value) => setIsCardLimitControlsOpen(value)}
                checked={isCardLimitControlsOpen}
              />
            </div>
            {isCardLimitControlsOpen ? (
              <InputWrapper title="Total card limit *">
                <CardLimitInput
                  placeholder="Add amount"
                  onChange={setTotalCardLimit}
                  value={totalCardLimit}
                  error={errors.totalCardLimit}
                />
              </InputWrapper>
            ) : (
              <Text variant="body" color="text-500">
                This template will not include card limits.
              </Text>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CardControlsStep;
