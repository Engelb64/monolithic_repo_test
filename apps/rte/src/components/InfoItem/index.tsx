import { Icon, type IconNames } from "@core/ui/components/Icon";
import { Text } from "@core/ui/components/Text";

export type InfoItemProps = {
  label: string;
  value: string;
  iconName?: IconNames;
  variant?: "return" | "icon";
};

export const InfoItem = ({ variant, iconName, label, value }: InfoItemProps) => {
  const isIconVariant = variant === "icon";
  const defaultIconName = iconName ?? "Check";
  return (
    <div className="flex h-10 items-center gap-2">
      <Icon
        size="large"
        name={isIconVariant ? defaultIconName : "CornerDownRight"}
        background={isIconVariant ? "primary-300" : "transparent"}
        color={isIconVariant ? "primary-400" : "text-400"}
      />
      <div className="flex h-10 flex-col justify-between">
        <Text variant="medium" color="text-400">
          {label}
        </Text>
        <Text variant="body" color="text-500">
          {value}
        </Text>
      </div>
    </div>
  );
};
