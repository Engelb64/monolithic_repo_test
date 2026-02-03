// FIXME: Linter issues exposed by refactoring this out of what was originally Mocks.ts. This whole file needs to be refactored and possibly even removed.
/* eslint-disable @typescript-eslint/await-thenable */
/* eslint-disable @typescript-eslint/no-misused-promises */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/require-await */
/* eslint-disable promise/prefer-await-to-then */

import { PassThrough, pipeline as pipelineCb, Readable } from "stream";
import { promisify } from "util";
import type { DeleteObjectRequest } from "aws-sdk/clients/s3";
import * as _ from "lodash";

import { Time, Utils } from "@core/common";

import { KeyValueStore } from "./KeyValueStore";

const pipeline = promisify(pipelineCb);

export class S3 {
  config: {
    region: string;
  };

  constructor(_params: unknown) {
    this.config = { region: "us-east-1" };
  }

  createBucket(params: { Bucket: string }, done?: () => void) {
    const kvs = KeyValueStore.getInstance();
    kvs.data[params.Bucket] = [];

    if (done) done();

    return {
      promise: () => Promise.resolve(),
    };
  }

  deleteObject(params: DeleteObjectRequest, done?: (err: unknown, data: unknown) => void) {
    const deleteObjectInternal = async () => {
      if (!params.Bucket) throw "Params doesn't include Bucket property.";
      if (!params.Key) throw "Params doesn't include Key property.";

      const kvs = KeyValueStore.getInstance();
      const items: { key: unknown }[] = kvs.data[params.Bucket];

      _.remove(items, (item) => item.key === params.Key);

      return {
        Body: {
          DeleteMarker: true,
          VersionId: Utils.newID(),
        },
      };
    };

    const promise = deleteObjectInternal()
      .then((item) => {
        if (done) done(null, item);

        return item;
      })
      .catch((err) => {
        if (done) done(err, null);

        throw err;
      });

    return {
      promise: () => promise,
    };
  }

  displayContents() {
    const kvs = KeyValueStore.getInstance();
    Utils.dumpJSON(kvs);
  }

  getObject(
    params: { Bucket?: string; Key?: string },
    done?: (err: unknown, value: { Body: unknown }) => void,
  ) {
    const getObjectInternal = async () => {
      if (!params.Bucket) throw "Params doesn't include Bucket property.";
      if (!params.Key) throw "Params doesn't include Key property.";

      const kvs = KeyValueStore.getInstance();
      const getItems = promisify<string, string, { Body: unknown }[]>(kvs.getItems.bind(kvs));
      const items = await getItems(params.Bucket, params.Key);

      if (!items || items.length === 0) {
        throw {
          message: "The specified key does not exist.",
          code: "NoSuchKey",
          region: null,
          time: Time.now(),
          requestId: Utils.newID(),
          extendedRequestId:
            "D/lKT0oIurke3D3JkEc0qsnjp6rqJp9XSfht2Jv7mMbjxIa+OZHYSR6KeLM/6t0EBYl4oCjhXF8=",
          statusCode: 404,
          retryable: false,
          retryDelay: 3.6757305608514645,
        };
      }

      return items.at(-1);
    };

    const promise = getObjectInternal()
      .then((item) => {
        // @ts-expect-error TS2345
        if (done) done(null, item);

        return item;
      })
      .catch((err) => {
        if (done) done(err, null!);

        throw err;
      });

    async function* stream() {
      const item = await promise;
      yield item?.Body;
    }

    return {
      promise: () => promise,
      createReadStream: () => Readable.from(stream()),
    };
  }

  headObject(params: AWS.S3.HeadObjectRequest) {
    return {
      promise: async (): Promise<AWS.S3.HeadObjectOutput> => {
        const isItemsExist = async () => {
          try {
            const kvs = KeyValueStore.getInstance();
            const getItems = promisify(kvs.getItems.bind(kvs));
            const items = await getItems(params.Bucket, params.Key);

            return !_.isEmpty(items);
          } catch {
            return false;
          }
        };

        const existItems = await isItemsExist();
        if (!existItems) throw { code: "NotFound" };

        const object = await this.getObject({ Bucket: params.Bucket, Key: params.Key }).promise();
        const response: AWS.S3.HeadObjectOutput = {
          DeleteMarker: _.isNil(object),
        };
        if (response.DeleteMarker) throw { code: "NotFound" };
        return response;
      },
    };
  }

  async getSignedUrl(operationName: string, params: any, done: any) {
    if (!done) return `https://${params.Bucket}/${params.Key}`;
    return done(null, `https://${params.Bucket}/${params.Key}`);
  }

  getSignedUrlPromise(operation: string, params: any) {
    const promisified = promisify(this.getSignedUrl.bind(this));

    return promisified(operation, params);
  }

  listObjects(params: any, done: any) {
    const data = {
      IsTruncated: false,
      Marker: null,
      NextMarker: null,
      Contents: [] as any[],
      Name: null,
      Prefix: params.Prefix,
      Delimiter: null,
      MaxKeys: 1000,
      CommonPrefixes: [],
      EncodingType: "url",
    };

    console.log();
    console.log("Calling listObjects() in Mock S3...");
    console.log();

    const kvs = KeyValueStore.getInstance();
    const items = kvs.data[params.Bucket];

    let s3Objects = [];
    //If the user passed a prefix, then only return the items where their keys start with the prefix.
    if (params.Prefix) {
      // @ts-expect-error TS2322
      s3Objects = _.filter(items, (item: any) => {
        return item.key.indexOf(params.Prefix) === 0;
      });
    }
    data.Contents = s3Objects;
    return done(null, data);
  }

  listObjectsV2(params: any) {
    return {
      promise: async () => {
        const kvs = KeyValueStore.getInstance();
        let items = kvs.data[params.Bucket] || [];
        if (params.Prefix) {
          items = items
            .filter((item: { key: string | any[] }) => item.key.indexOf(params.Prefix) === 0)
            .map((item: any) => ({
              ...item,
              Key: item.key,
            }));
        }
        return {
          Contents: items,
          IsTruncated: false,
          KeyCount: items.length,
          MaxKeys: items.length,
          Name: params.Bucket,
          Prefix: params.Prefix,
        };
      },
    };
  }

  putObject(params: any, done?: any): any {
    if (!done)
      return {
        promise: () => {
          const f = promisify(this.putObject.bind(this)) as (arg1: any) => Promise<unknown>;
          return f(params);
        },
      };

    if (!Object.prototype.hasOwnProperty.call(params, "Bucket"))
      return done("Params doesn't include Bucket property.");
    if (!Object.prototype.hasOwnProperty.call(params, "Key"))
      return done("Params doesn't include Key property.");

    const kvs = KeyValueStore.getInstance();

    const s3Data = {
      ETag: Utils.newID(), //look more like what S3 returns. Don't use them for anything critical.
      Body: params.Body, //NOTE: These are arbitrary values to make the response
      LastModified: Time.now(), //Sets timestamp in ISO format.
      VersionId: 1,
    };

    kvs.addItem(params.Bucket, params.Key, s3Data, (err: any, data: any) => {
      if (err) return done(err);

      return done(null, {
        ETag: s3Data.ETag,
        VersionId: s3Data.VersionId,
      });
    });
  }

  async upload(params: any, done?: any) {
    const stream = params.Body;
    const streamWriteable = new PassThrough({
      objectMode: true,
      highWaterMark: 16 * 1024 * 1024,
    });

    await pipeline(stream, streamWriteable);

    let fileBuffer = Buffer.alloc(0);
    for await (const chunk of streamWriteable) {
      fileBuffer = Buffer.concat([fileBuffer, chunk]);
    }

    params.Body = fileBuffer;

    if (!done) {
      const res = this.putObject(params).promise();
      return { promise: async () => await res };
    }

    if (!Object.prototype.hasOwnProperty.call(params, "Bucket"))
      return done("Params doesn't include Bucket property.");
    if (!Object.prototype.hasOwnProperty.call(params, "Key"))
      return done("Params doesn't include Key property.");

    const s3Data = {
      ETag: Utils.newID(), //look more like what S3 returns. Don't use them for anything critical.
      Body: params.Body, //NOTE: These are arbitrary values to make the response
      LastModified: Time.now(), //Sets timestamp in ISO format.
      VersionId: 1,
    };

    const kvs = KeyValueStore.getInstance();

    kvs.addItem(params.Bucket, params.Key, s3Data, (err: any, data: any) => {
      if (err) return done(err);
      return done(null, {
        ETag: s3Data.ETag,
        VersionId: s3Data.VersionId,
      });
    });
  }

  putJSONFile(params: any, obj: object, done: any) {
    if (Object.prototype.hasOwnProperty.call(params, "Body"))
      return done("Params already includes body.");
    params.Body = JSON.stringify(obj).toString();
    this.putObject(params, done);
  }

  copyObject(params: any) {
    return {
      promise: async () => {
        const key = params.CopySource.startsWith(params.Bucket)
          ? params.CopySource.replace(`${params.Bucket}/`, "")
          : params.CopySource;

        const copyParams = {
          Bucket: params.Bucket,
          Key: key,
        };
        const objectToCopy = await this.getObject(copyParams);
        const putParams = {
          Bucket: params.Bucket,
          Key: params.Key,
          Body: objectToCopy,
        };
        return this.putObject(putParams);
      },
    };
  }
}
