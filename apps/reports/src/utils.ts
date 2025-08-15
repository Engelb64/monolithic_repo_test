import { Utils } from "@core/common";

export class ReportsUtils {
  static getTempFileName(): string {
    const tempID = Utils.newID();
    return `temp/${tempID}`;
  }

  static parseYear(value: string): number {
    return Number.parseInt(value);
  }

  static getReportBucketPath(orgID: string, year: number, type: string): string {
    return `private/${orgID}/${type}/${year}`;
  }

  static getFileFromPath(path: string) {
    const fileName = path.split("/").pop();
    if (!fileName) return null;

    const extension = fileName.split(".").pop();
    if (!extension) return null;

    const [shortName] = fileName.split(".");

    return {
      longName: fileName,
      shortName,
      extension,
    };
  }
}
