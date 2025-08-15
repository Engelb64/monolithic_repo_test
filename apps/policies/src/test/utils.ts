import { Mocks } from "@core/test-utils";

export class S3 {
  static async getObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.getObject(params, (err, data) => {
        return err ? reject(err) : resolve(data);
      });
    });
  }

  static async putObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.putObject(params, (err) => {
        return err ? reject(err) : resolve(true);
      });
    });
  }

  static putJSONFIle = (_ctx, params, body) => {
    return new Promise((resolve, reject) => {
      // not an official S3 function
      const s3 = new Mocks.S3({});
      s3.putJSONFile(params, body, (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      });
    });
  };
}

export function getBucketName() {
  return "cid-dev-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f";
}
