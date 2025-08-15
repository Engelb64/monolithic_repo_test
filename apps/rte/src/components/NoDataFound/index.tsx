import { Text } from "@core/ui";

import NoDataIcon from "../../assets/imgs/no-data-reports-and-analytics.svg?react";

const NoDataFound = ({ message = "No data found for this query." }) => (
  <div className="flex size-full flex-col items-center justify-center">
    <NoDataIcon />
    <Text className="mt-4 text-text-400">{message}</Text>
  </div>
);

export default NoDataFound;
