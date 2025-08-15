import type { IContext } from "@core/common";

import { SftpImportLogicType } from "./interfaces";

export const formatString = (str: string): string => {
  return new URLSearchParams(`name=${str}`).get("name") || "";
};

export const getExtension = (str: string): string => {
  return str.split(".").pop() || "";
};

export const removeExtension = (str: string): string => {
  return str.split(".").slice(0, -1).join(".");
};

export const getImportLogicType = (str: string): SftpImportLogicType => {
  return str.toLowerCase().includes("_deactivateandappend")
    ? SftpImportLogicType.DEACTIVATE_APPEND
    : SftpImportLogicType.APPEND;
};

export const removeDeactivateAndAppendSuffix = (str: string): string => {
  return str.replace(/(_deactivateandappend)$|(_append)$/gi, "");
};

export const getCleanName = (str: string): string => {
  const nameWithoutExtension = removeExtension(str);
  const splittedArr = removeDeactivateAndAppendSuffix(nameWithoutExtension).split(".");

  if (splittedArr.length === 1) {
    return splittedArr[0] ?? "";
  }

  const lastSegment = splittedArr.at(-1);
  if (lastSegment?.includes("error") || lastSegment?.includes("mappingrules")) {
    return splittedArr.slice(0, -1).join(".");
  }

  return splittedArr.join(".");
};

export const getDeactivateFlagFromFileName = (ctx: IContext, fileName: string): boolean => {
  return removeExtension(fileName).toLowerCase().endsWith("_deactivateandappend");
};
