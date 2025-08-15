import { readFile, utils, type WorkSheet } from "xlsx";

export const getXLSXData = (filePath: string, sheetName?: string) => {
  const workbook = readFile(filePath);
  const worksheet: WorkSheet | undefined = sheetName
    ? workbook.Sheets[sheetName]
    : workbook.Sheets[workbook.SheetNames[0]!];
  if (!worksheet) {
    throw new Error(`Can't find '${sheetName ?? "default"}' worksheet in ${filePath}`);
  }
  const data = utils.sheet_to_json(worksheet);
  return data;
};
