import { Icon, Text } from "@core/ui";

export const LockedCardInfoBanner = () => (
  <div className="border-danger-500 bg-danger-300 flex items-center gap-2 self-stretch rounded-lg border border-solid p-3">
    <Icon name="Lock" color="danger-500" size="small" />
    <Text variant="medium">Please contact an admin to unlock your card. </Text>
  </div>
);
