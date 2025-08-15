import { useCallback, useState } from "react";

import type { DateRange } from "@core/ui";

import type { ConflictWith } from "../components/ConflictWarning";
import { checkDatesForConflict } from "../utils";

export type Warnings = {
  autoClose: ConflictWith[];
  lock: ConflictWith[];
  temporaryLimit: ConflictWith[];
};

type CheckForConflictsParams = {
  autoCloseDate?: Date;
  lockEndDate?: Date;
  lockStartDate?: Date;
  temporaryLimitDateRange?: DateRange;
};

export const useCompareDates = () => {
  const [warnings, setWarnings] = useState<Warnings>({
    autoClose: [],
    lock: [],
    temporaryLimit: [],
  });

  const checkForConflicts = useCallback(
    ({
      autoCloseDate,
      lockStartDate,
      lockEndDate,
      temporaryLimitDateRange,
    }: CheckForConflictsParams) => {
      const autoClose: ConflictWith[] = [];
      const temporaryLimit: ConflictWith[] = [];
      const lock: ConflictWith[] = [];

      if (autoCloseDate && lockStartDate) {
        let hasConflict = checkDatesForConflict({
          operator: "lte",
          dateToCompare: autoCloseDate,
          dateToCompareWithFrom: lockStartDate,
        });
        if (lockEndDate && !hasConflict) {
          hasConflict = checkDatesForConflict({
            operator: "lte",
            dateToCompare: autoCloseDate,
            dateToCompareWithFrom: lockEndDate,
          });
        }
        if (hasConflict) {
          autoClose.push("locking schedule");
          lock.push("auto-close date");
        }
      }
      if (autoCloseDate && temporaryLimitDateRange?.from && temporaryLimitDateRange.to) {
        const hasConflict =
          checkDatesForConflict({
            operator: "lte",
            dateToCompare: autoCloseDate,
            dateToCompareWithFrom: temporaryLimitDateRange.from,
          }) ||
          checkDatesForConflict({
            operator: "lte",
            dateToCompare: autoCloseDate,
            dateToCompareWithFrom: temporaryLimitDateRange.to,
          });
        if (hasConflict) {
          autoClose.push("temporary limit dates");
          temporaryLimit.push("auto-close date");
        }
      }
      if (lockStartDate && temporaryLimitDateRange?.from && temporaryLimitDateRange.to) {
        let hasConflict = checkDatesForConflict({
          operator: "between",
          dateToCompare: lockStartDate,
          dateToCompareWithFrom: temporaryLimitDateRange.from,
          dateToCompareWithTo: temporaryLimitDateRange.to,
        });

        if (!hasConflict) {
          hasConflict = checkDatesForConflict({
            operator: lockEndDate ? "between" : "gte",
            dateToCompare: temporaryLimitDateRange.from,
            dateToCompareWithFrom: lockStartDate,
            dateToCompareWithTo: lockEndDate,
          });
        }

        if (hasConflict) {
          lock.push("temporary limit dates");
          temporaryLimit.push("locking schedule");
        }
      }

      setWarnings({
        lock,
        temporaryLimit,
        autoClose,
      });
    },
    [],
  );

  return { warnings, checkForConflicts };
};
