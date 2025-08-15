import { Text } from "@core/ui";

type PlatformInfoProps = {
  amount: number;
  colorClass: string;
  label: string;
  percentage: string;
};

export const PlatformInfo = ({ label, amount, percentage, colorClass }: PlatformInfoProps) => (
  <div className="mt-2 flex items-center">
    <span className={`${colorClass} mr-2 inline-block size-2 rounded-full`} />
    <div className="flex flex-col">
      <div className="flex items-center whitespace-nowrap">
        <Text className="m-0 mr-2 ">{label}</Text>
        <span className="bg-neutrals-250 mr-2 inline-block h-3 w-px" />
        <Text className="m-0 mr-[0.375rem] " weight="bold">
          ${amount.toLocaleString()}
        </Text>
        <div className="bg-text-500 mr-[0.375rem] size-[0.3rem] rounded-full" />
        <Text className="m-0 mr-1 ">{percentage}</Text>
      </div>
    </div>
  </div>
);
