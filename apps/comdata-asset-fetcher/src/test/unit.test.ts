import fs from "fs";
import type stream from "stream";
import { describe, expect, it, vi } from "vitest";

import { Config } from "@core/common";
import { Mocks } from "@core/test-utils";

import { Service, type TSFTPConfig } from "../service";

/**
 * We need a mock config to pass into a couple functions.
 * However, it doesn't need to actually have a value.
 */
const mockConfig = {} as unknown as TSFTPConfig;

let copyToRemoteError: Error;

class S3Mock extends Mocks.S3 {
  upload(params, done) {
    if (params.Key === "ac29/AG847.AG847.AC00029.07122023.03561348") {
      params.Body.on("data", (chunk) => {
        const line = chunk.toString("utf8") as string;
        if (line.startsWith("1001")) {
          const cardNumber = line.slice(199, 215);
          expect(/XXXXXXXXXXXX\d{4}/.test(cardNumber)).to.equal(true);
        }
      });

      return {
        promise: () =>
          new Promise((resolve) => {
            setTimeout(resolve, 1000);
          }),
      } as unknown as Promise<any>;
    } else {
      if (!done) {
        return { promise: () => Promise.resolve({}) } as unknown as Promise<unknown>;
      }
      return Promise.resolve({} as unknown);
    }
  }
}

const S3UtilsV2Mock = {
  copyFile: (src: string, remoteBucke: string, destPath: string) => {
    try {
      expect(src).to.be.equal("cid-credit-statements/ac29/AG847.AG847.AC00029.07122023.03561348");
      expect(remoteBucke).to.be.equal("remote-bucket");
      expect(destPath).to.be.equal("ac29/2023/07/12/AG847.AG847.AC00029.07122023.03561348");
      return Promise.resolve();
    } catch (e) {
      // we do not want to throw an error inside code, as this part isn't critical and we don't want to disrupt the process
      // but we want to test this thing and throw an error inside unit-test
      copyToRemoteError = e as Error;
    }
  },
};

const ctx = Mocks.getMockContext({
  service: "test-comdata-asset-fetcher",
  params: {
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: S3Mock,
    // @ts-expect-error TS2740 (force the mock past IDependencies hard typing)
    s3UtilsV2: S3UtilsV2Mock,
  },
  useLogger: true,
});

ctx.user.ID = "MOCK_USER_ID";
ctx.user.orgID = "MOCK_ORG";

Config.mockKey(ctx, "comdata-SFTP-access", {
  host: "host",
  port: "port",
  protocol: "protocol",
  username: "username",
  password: "password",
  remotePath: "remotePath",
});

Config.mockKey(ctx, "assets-fetcher", {
  remoteBucket: "remote-bucket",
});

const sftpMock = {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  connect: async (/* config: TSFTPConfig */) => {},
  list: (/* route: string */) => {
    return Promise.resolve([
      {
        type: "-",
        name: "test1.xls",
      },
      {
        type: "-",
        name: "test2.xls",
      },
      {
        type: "-",
        name: "AG847.AG847.AC00029.07122023.03561348",
      },
    ]);
  },
  get: (remotePath: string, writeStream: stream.PassThrough) => {
    if (remotePath.endsWith("AG847.AG847.AC00029.07122023.03561348")) {
      const fileRead = fs.createReadStream(`${__dirname}/AG847.AG847.AC00029.07122023.03561348`);
      fileRead.on("data", (chunk) => writeStream.write(chunk));
      return Promise.resolve(writeStream);
    }

    return Promise.resolve(undefined);
  },
  end: async () => {
    return Promise.resolve(true);
  },
};

const connectSpy = vi.spyOn(sftpMock, "connect");
const listSpy = vi.spyOn(sftpMock, "list");
const getSpy = vi.spyOn(sftpMock, "get");
const endSpy = vi.spyOn(sftpMock, "end");

const mockConnectToSFTP = vi.spyOn(Service, "connectToSFTP").mockResolvedValue(sftpMock);

describe("Service", () => {
  it("should get files", async () => {
    await Service.getFiles(ctx, mockConfig);
    expect(mockConnectToSFTP).toHaveBeenCalledOnce();
    expect(connectSpy).not.toHaveBeenCalled(); // bypassed by call to mockConnectToSFTP
    expect(listSpy).toHaveBeenCalledOnce();
    expect(getSpy).toHaveBeenCalledTimes(3);
    expect(endSpy).toHaveBeenCalledOnce();

    if (copyToRemoteError) throw copyToRemoteError;
  });
});
