import { normalizeDate } from "../CardControlsSidebar/utils";

export const getScheduleInfoText = (
  action: "Admin lock" | "Unlock",
  startDate: string,
  endDate?: string,
) => {
  let datePart = normalizeDate(startDate, "MMM D, YYYY");
  if (endDate) {
    datePart += ` to ${normalizeDate(endDate, "MMM D, YYYY")}`;
  }
  return `${action} card from ${datePart}.`;
};
