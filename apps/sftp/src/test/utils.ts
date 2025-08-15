import { type IContext } from "@core/common";
import { Mocks, type IApiCaller } from "@core/test-utils";

import type { ExtendedS3Event } from "../interfaces";
import { Service } from "../service";

export class S3Mock extends Mocks.S3 {
  listObjectsV2(params: { Bucket: string; Prefix: string }) {
    return {
      promise: async () => {
        const items = [
          {
            Key: "orgId/users.csv",
          },
          {
            Key: "orgId/custom.csv",
          },
          {
            Key: "orgId/f7e47531-cac2-4745-bc20-0de026b1eed4.csv",
          },
          {
            Key: "orgId/f7e47531-cac2-4745-bc20-0de026b1eed4.error.csv",
          },
        ];

        return Promise.resolve({
          Contents: items,
          IsTruncated: false,
          KeyCount: items.length,
          MaxKeys: items.length,
          Name: params.Bucket,
          Prefix: params.Prefix,
        });
      },
    };
  }

  copyObject() {
    return {
      promise: () => Promise.resolve({}),
    };
  }

  deleteObject() {
    return {
      promise: () => Promise.resolve({ Body: { DeleteMarker: true, VersionId: "1" } }),
    };
  }

  deleteObjects() {
    return {
      promise: () => Promise.resolve({}),
    };
  }

  upload() {
    return {
      promise: () => Promise.resolve({}),
    } as unknown as Promise<unknown>;
  }
}

export class SftpMock {
  public static allUsers: any = [];

  createUser(params) {
    return {
      promise: () => {
        SftpMock.allUsers.push({ ServerId: params.ServerId, UserName: params.UserName });
        return Promise.resolve({ ServerId: params.ServerId, UserName: params.UserName });
      },
    };
  }

  importSshPublicKey(params: { SshPublicKeyBody: string }) {
    return {
      promise: () =>
        Promise.resolve({
          ServerId: "ServerId",
          SshPublicKeyId: params.SshPublicKeyBody,
          UserName: "UserName",
        }),
    };
  }

  deleteSshPublicKey(params: { SshPublicKeyId: string }) {
    return {
      promise: () =>
        Promise.resolve({
          ServerId: "ServerId",
          SshPublicKeyId: params.SshPublicKeyId,
          UserName: "UserName",
        }),
    };
  }

  deleteUser(params) {
    return {
      promise: () => {
        const filteredUsers = SftpMock.allUsers.filter((item) => item.UserName !== params.UserName);
        SftpMock.allUsers = filteredUsers;
        return Promise.resolve({
          ServerId: "ServerId",
          UserNames: "UserName",
        });
      },
    };
  }

  describeUser(params) {
    return {
      promise: () => {
        const user = SftpMock.allUsers.find((item) => item.UserName === params.UserName);
        return Promise.resolve({
          User: user,
        });
      },
    };
  }
}

export function getService(ctx: IContext) {
  return new Service(ctx.params!);
}

export const buildS3Event = (key: string): ExtendedS3Event => {
  return {
    eventTime: "2022-02-08T00:41:26.803Z",
    expiredDays: 90,
    Records: [
      {
        eventName: "test",
        s3: {
          object: {
            key,
          },
          bucket: {
            name: "name",
          },
        },
        eventTime: "2022-02-08T00:41:26.803Z",
      },
    ],
  } as ExtendedS3Event;
};

export const createConfiguration = async <T>(callApi: IApiCaller) => {
  const postRequest = {
    httpMethod: "POST",
    url: "/v3.0/configure",
    body: {},
  };

  return await callApi<T>(postRequest);
};
