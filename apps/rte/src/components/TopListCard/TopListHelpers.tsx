import { Icon, Text, type IconNames } from "@core/ui";

export const formatPercentage = (onPlatform: number, total: number): string => {
  return total > 0 ? `${((onPlatform / total) * 100).toFixed(0)}%` : "0%";
};

const getIconNameByBookingType = (bookingType?: string): IconNames => {
  switch (bookingType) {
    case "hotel":
      return "BedDouble";
    case "airfare":
      return "Plane";
    case "vehicleRental":
      return "CarFront";
    default:
      return "Plane";
  }
};

export const TopListCardIconOrText = (props: {
  bookingType: string | undefined;
  logo: string | undefined;
  name: string;
}) => {
  const { name, bookingType, logo } = props;
  if (logo) {
    return (
      <img
        src={logo}
        alt={`${name} logo`}
        className="h-8 rounded-full border-solid border-[#E2E8F0]"
      />
    );
  }

  if (bookingType) {
    return (
      <Icon
        name={getIconNameByBookingType(bookingType)}
        size="medium"
        color="neutrals-600"
        background="neutrals-200"
      />
    );
  }

  const initials = name
    .split(" ")
    .map((word) => word[0])
    .join("");

  return (
    <Text variant="medium" color="text-50">
      {initials}
    </Text>
  );
};
