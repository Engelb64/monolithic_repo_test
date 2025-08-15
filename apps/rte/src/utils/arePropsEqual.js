import { isEqual } from "lodash";

export const arePropsEqual = (prevProps, nextProps) => {
  if (
    nextProps?.isPageVisible !== undefined &&
    nextProps?.isPageVisible !== null &&
    !nextProps?.isPageVisible
  ) {
    return true;
  }

  return isEqual(prevProps, nextProps);
};
