import { getCadenceFrequency, type TCadence } from "@core/cards-sdk";
import { Text } from "@core/ui";

import { Cell } from "../components/Cell";

type FrequencyColumnProps = {
  cadence?: TCadence;
};

export const FrequencyColumn: React.FC<FrequencyColumnProps> = ({
  cadence,
}: FrequencyColumnProps) => {
  const cycletype = getCadenceFrequency(cadence);
  return (
    <Cell>
      <Text>{cycletype}</Text>
    </Cell>
  );
};
