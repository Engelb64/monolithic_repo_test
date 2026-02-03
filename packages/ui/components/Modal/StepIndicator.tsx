import { cn } from "../../lib/utils";
import { Icon } from "../Icon";
import { Text } from "../Text";

type StepIndicatorProps = {
  currentStep: number;
  steps: string[];
};

const StepIndicator = ({ currentStep, steps }: StepIndicatorProps) => {
  return (
    <div className="flex space-x-4">
      {steps.map((step, index) => {
        const isCurrentStep = index === currentStep;
        return (
          <div key={step} className="flex items-center space-x-2">
            <div
              className={`flex size-[1.25rem] items-center justify-center rounded-full ${
                isCurrentStep ? "bg-primary-600" : "bg-neutrals-400"
              }`}
            >
              <Text variant="subtext" color="text-50" className="font-[375]">
                {index + 1}
              </Text>
            </div>
            <Text
              variant="subtext"
              color={isCurrentStep ? "primary-600" : "text-300"}
              className="font-[375]"
            >
              {step}
            </Text>
          </div>
        );
      })}
    </div>
  );
};

const FullScreenStepIndicator = ({ currentStep, steps }: StepIndicatorProps) => {
  return (
    <div className="flex flex-col p-[0.25rem]">
      {steps.map((step, index) => {
        const isDoneStep = index < currentStep;
        const isCurrentStep = index === currentStep;
        let color: string;
        if (isDoneStep) {
          color = "success-500";
        } else if (isCurrentStep) {
          color = "primary-500";
        } else {
          color = "text-400";
        }

        return (
          <div
            key={step}
            className={cn(
              "flex items-center space-x-4 p-2",
              isCurrentStep && "rounded bg-neutrals-100",
            )}
          >
            <div
              className={cn(
                "border-solid flex size-[18px] items-center justify-center rounded-full border-2",
                `border-${color}`,
              )}
            >
              {isDoneStep ? (
                <Icon name="Check" color={color} size="xsmall" />
              ) : (
                <Text variant="small" color={color}>
                  {index + 1}
                </Text>
              )}
            </div>
            <Text variant="subtext" color={color}>
              {step}
            </Text>
          </div>
        );
      })}
    </div>
  );
};

export { StepIndicator, FullScreenStepIndicator };
