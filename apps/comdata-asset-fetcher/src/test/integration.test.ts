import {
  describe,
  expect,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type Context,
} from "vitest";

import { Services, type IContext } from "@core/common";
import { Expect, Mocks } from "@core/test-utils";

import { Service, type IComdataFile, type TSFTPAccessConfig, type TSFTPConfig } from "../service";

export type IntegrationTestContext = {
  ctx: IContext;
} & Context;

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<IntegrationTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<IntegrationTestContext>;

describe("Connects to SFTP", { retry: 2 }, () => {
  beforeEach((context) => {
    context.ctx = Mocks.getMockContext({
      service: "comdata-asset-fetcher-integraton",
      overrideEnv: "stage",
      params: {
        LambdaServiceRequest: Services.LambdaServiceRequest,
        IsIntegrationTest: true,
      },
      useLogger: false,
    });
  });

  it("SFTP Access Config is valid", async ({ ctx }) => {
    const config = await ctx.queryConfig!<TSFTPAccessConfig>(Service.SFTPAccessFileName);
    Expect.exists(config);
    expect(config.host).to.have.length.greaterThan(0);
    expect(config.password).to.have.length.greaterThan(0);
    expect(config.port).to.have.length.greaterThan(0);
    expect(config.protocol).to.have.length.greaterThan(0);
    expect(config.remotePath).to.have.length.greaterThan(0);
    expect(config.username).to.have.length.greaterThan(0);
  });

  describe(
    "Live CorPay SFTP interaction",
    {
      timeout: 15_000,
      /**
       * This test suite is expected to work, but is left disabled because it interacts with the
       * live CorPay server and we don't want to set off their intrusion-detection alarms (which
       * is also why we do NOT download/upload any files).
       */
      skip: true,
    },
    () => {
      it("Can connect to SFTP", async ({ ctx }) => {
        const bareConfig = await ctx.queryConfig!<TSFTPAccessConfig>(Service.SFTPAccessFileName);
        Expect.exists(bareConfig);
        const config: TSFTPConfig = {
          ...bareConfig,
          uploadOnSave: false,
        };

        const sftp = await Service.connectToSFTP(ctx, config);
        try {
          const stats = await sftp.stat("/");
          expect(stats?.isDirectory).to.be.true;

          // It would be nice if we could confirm files exist, but the prod script moves files
          // out of the directory, so it is often empty.
          const data: IComdataFile[] = await sftp.list("/");
          expect(data?.length).to.exist;
        } finally {
          const ended = await sftp.end();
          expect(ended).to.be.true;
        }
      });
    },
  );
});
