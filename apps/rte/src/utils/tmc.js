import { isObject } from "lodash";

export const getPartners = (partners) =>
  isObject(partners) ? Object.values(partners).filter((p) => p !== null && isObject(p)) : [];
