import { readFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import { z } from "zod";

import { TravelDataUtils } from "@core/center-sdk";
import { RoleCode, Services, Utils } from "@core/common";

const patchInputSchema = z.array(
  z.object({
    orgID: z.string(),
    bookingID: z.string(),
    // IBookingPatch[]
    patch: z
      .object({
        op: z.string(),
        path: z.string(),
        value: z.union([
          z.string(),
          z.number(),
          z.boolean(),
          z.array(z.unknown()),
          z.record(z.unknown()),
        ]),
      })
      .array(),
  }),
);

const main = async function () {
  const filePath = path.resolve("./batch-update-bookings/input.json");
  const operations = patchInputSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));

  if (!process.env.TSID_ENVIRONMENT || !["stage", "prod"].includes(process.env.TSID_ENVIRONMENT)) {
    console.error("Please set TSID_ENVIRONMENT to stage or prod");
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }

  // Give aws-sdk a chance to print things to the console
  await Utils.wait(1000);

  // I'd love for @scripts/console#ask() to work here as a confirmation but it complains about requires and es-modules
  process.stderr.write(
    "\n\n" +
      `You are about to batch update ${operations.length} booking${
        operations.length == 1 ? "" : "s"
      } in ${process.env.TSID_ENVIRONMENT}.\n` +
      "To cancel, press control-C before the countdown ends.\n",
  );
  let delay = 10;
  while (delay > 0) {
    process.stderr.write(`\r${delay}... `);
    delay--;
    await Utils.wait(1000);
  }
  process.stderr.write("\rRunning...\n");

  const ctx = getCtxMock(true);
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  // Tell the lambda that we're a CR user (this feels like a security issue)
  ctx.user.roles = [RoleCode.CR];

  let i = 0;
  for (const op of operations) {
    i++;
    ctx.user.orgID = op.orgID;
    process.stderr.write(`\r${i} / ${operations.length} `);
    await TravelDataUtils.updateBooking(ctx, {
      bookingID: op.bookingID,
      body: op.patch,
      queryParams: { orgid: op.orgID },
    });
  }

  process.stderr.write("\nDone!\n");
};

if (require.main === module) {
  void main();
}
