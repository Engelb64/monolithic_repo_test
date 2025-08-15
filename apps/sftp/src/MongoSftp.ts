import { Utils, type IContext } from "@core/common";
import {
  DefaultTransformer,
  MongoInstance,
  toDate,
  toMongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import type {
  SftpFileStatus,
  SftpFileType,
  SftpImportLogicType,
  SftpSortingOrder,
} from "./interfaces";

type ISftpDoc = {
  date: string | Date;
  errorFilePath: string | null;
  fileName: string;
  hasError: boolean;
  importLogicType: SftpImportLogicType;
  originalFilePath: string;
  status: SftpFileStatus;
  type: SftpFileType;
  ID?: string;
  orgID?: string;
};

export class MongoSftp {
  private wrapper: MongoWrapper<ISftpDoc> | undefined = undefined;

  private static instance: MongoInstance | undefined = undefined;

  constructor(private ctx: IContext) {}

  private static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private async getWrapper(): Promise<MongoWrapper<ISftpDoc>> {
    if (!this.wrapper) {
      const instance: MongoInstance = MongoSftp.getInstance(this.ctx);
      this.wrapper = await instance.getWrapper<ISftpDoc>(
        "Sftp",
        new DefaultTransformer(this.ctx, "ID", this.ctx.user?.orgID),
      );
    }
    return this.wrapper;
  }

  async getAll(sort: string, direction: SftpSortingOrder): Promise<ISftpDoc[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray({}, { sort: [sort, direction] });
  }

  async create(file: ISftpDoc, orgID: string): Promise<void> {
    try {
      const wrapper = await this.getWrapper();

      await wrapper.insert({
        ID: Utils.newID(),
        ...file,
        date: toDate(new Date(file.date))!,
      });
    } catch (err) {
      this.ctx.logger.error(`Failed inserting ${file.fileName}`, {
        file: JSON.stringify(file),
        err,
        orgID,
      });
      throw err;
    }
  }

  async deleteByFileName(filePath: string, orgID: string) {
    try {
      const wrapper = await this.getWrapper();
      await wrapper.hardDeleteMany({
        originalFilePath: filePath,
        "_id.orgID": toMongoUUID(orgID),
      });
    } catch (err) {
      this.ctx.logger.error(`Failed deleting file path ${filePath} for organization ${orgID}`, err);
    }
  }

  async deleteByExpireDays(days: number) {
    try {
      const date = new Date();
      // @ts-expect-error TS2533
      const deletionDate = toDate(date.setDate(date.getDate() - days)).toISOString();
      const wrapper = await this.getWrapper();
      const res = await wrapper.hardDeleteMany({ date: { $lt: deletionDate } });
      this.ctx.logger.info(
        `Removed ${res.deletedCount} expired sftp files for the last ${days} days`,
      );
    } catch (err) {
      this.ctx.logger.error(`Remove expired sftp files older ${days} days`, err);
    }
  }
}
