import { InfoItem } from "../InfoItem";

const toLocaleAmount = (amount: number) => {
  return Math.ceil(amount / 100).toLocaleString();
};

export const CardLimits = ({
  totalCardLimit,
  maxDailyLimit,
  singleTransactionLimit,
}: {
  maxDailyLimit: number | undefined;
  singleTransactionLimit: number | undefined;
  totalCardLimit: number | undefined;
}) => {
  return (
    <div className="flex w-full flex-col gap-4">
      {totalCardLimit != null && (
        <InfoItem
          label="Total card limit"
          value={`$${toLocaleAmount(totalCardLimit)}`}
          iconName="DollarSign"
          variant="icon"
        />
      )}
      {(maxDailyLimit != null || singleTransactionLimit != null) && (
        <div className="flex flex-col gap-2 rounded-lg border border-solid border-neutrals-300 py-2 pr-2.5">
          {maxDailyLimit != null && (
            <InfoItem
              label="Max daily limit"
              value={`$${toLocaleAmount(maxDailyLimit)}`}
              variant="return"
            />
          )}

          {singleTransactionLimit != null && (
            <InfoItem
              label="Single transaction limit"
              value={`$${toLocaleAmount(singleTransactionLimit)}`}
              variant="return"
            />
          )}
        </div>
      )}
    </div>
  );
};
