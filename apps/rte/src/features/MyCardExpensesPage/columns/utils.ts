import { formatNumber } from "@core/ui-legacy/utils";

import { convertToWholeDistance } from "../../../utils/expense";

export const getMileage = (customFields: string) => {
  const fields = JSON.parse(customFields) || {};
  const distance = convertToWholeDistance(fields.distance || 0);
  const units = fields.distanceUnits;

  return formatNumber({ value: distance, suffix: units });
};
