import { Input, Text } from "@core/ui";

type CardNameInputProps = {
  label: string;
  setValue: (value: string) => void;
  errorMessage?: string;
  value?: string;
};

export const CardNameInput = ({ errorMessage, value, setValue, label }: CardNameInputProps) => {
  return (
    <div className="flex flex-[1_0_0] flex-col items-start">
      <Text color="text-500" className="text-sm/5" weight="bold">
        {label}*
      </Text>
      <Input
        placeholder={label}
        className={`focus:border-text-500 ${
          errorMessage ? "border-danger-600" : "border-neutrals-300"
        } rounded-[0.25rem] border border-solid bg-neutrals-50 outline-none placeholder:!text-[color:var(--cen-colors-placeholder-500)]`}
        defaultValue={value}
        onChange={(e) => setValue(e.target.value)}
      />
      {errorMessage && (
        <Text variant="subtext" color="danger-600">
          {errorMessage}
        </Text>
      )}
    </div>
  );
};
