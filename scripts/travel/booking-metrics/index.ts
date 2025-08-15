#!ts-node
import * as XLSX from "xlsx";

import { DateTime, getCtx, loadConfig, S3UtilsV2, type IContext } from "@core/common";
import { MongoInstance } from "@core/mongo";

import { MongoBookingMetrics } from "./MongoBookingMetrics";

export class Metrics {
  private static percent = (num, div) => {
    return {
      t: "n",
      z: "0.00%",
      f: `=B${num}/B${div}`,
    };
  };

  /**
   *
   * @param input.ctx
   * @param input.orgIDs List of orgIDs to run metrics for (leave empty to query all)
   * @param input.startDate Optional startDate (defaults to: start of day one week before yesterday)
   * @param input.endDate  Optional endDate (defaults to: start of day for yesterday)
   */
  public static async generateBookingMetrics({
    ctx,
    orgIDs,
    startDateInput,
    endDateInput,
  }: {
    ctx: IContext;
    orgIDs: string[];
    endDateInput?: Date;
    startDateInput?: Date;
  }): Promise<void> {
    const mongo = new MongoBookingMetrics(ctx);

    const today = DateTime.now().setZone("America/Los_Angeles").startOf("day");
    // start of day one week before yesterday
    const startDate = startDateInput ?? today.plus({ days: -8 }).toJSDate();
    const endDate = endDateInput ?? today.plus({ days: -1 }).toJSDate();

    const cursor = await mongo.getTMCMatchingMetrics(orgIDs, startDate, endDate);
    const data = await cursor.toArray();

    const metricsSheetName = "Booking Metrics";
    const dataSheetName = "Raw Data";
    const bookingType = `'${dataSheetName}'!$B:$B`;
    const isOOP = `'${dataSheetName}'!$L:$L`;
    const numConflicting = `'${dataSheetName}'!$M:$M`;
    const userUnmatch = `'${dataSheetName}'!$N:$N`;
    const matchGood = `'${dataSheetName}'!$P:$P`;
    const matchPerfect = `'${dataSheetName}'!$T:$T`;
    const matchPromote = `'${dataSheetName}'!$X:$X`;

    let row = 0;
    const formulas: any[] = [];
    const push = (r) => {
      formulas.push(r);
      row++;
    };
    push(["Metric Name", "Metric Value"]);
    push(["Start Date", startDate]);
    push(["End Date", endDate]);
    push(["Num Bookings", { t: "n", f: `=COUNTIF(${bookingType},"<>")` }]);
    const totalBookingsRow = row;
    push(["Num Bookings, Card", { t: "n", f: `=COUNTIF(${isOOP},"FALSE")` }]);
    push(["Num Bookings, Card%", Metrics.percent(row, totalBookingsRow)]);
    push(["Num Bookings, OOP", { t: "n", f: `=COUNTIF(${isOOP},"TRUE")` }]);
    push(["Num Bookings, OOP%", Metrics.percent(row, totalBookingsRow)]);

    for (const [type, name] of Object.entries({
      airfare: "Airfare",
      hotel: "Hotel",
      vehicleRental: "Vehicle",
    })) {
      push([`${name} Bookings`, { t: "n", f: `=COUNTIF(${bookingType},"${type}")` }]);
      const totalRow = row; // num bookings of type and oopType
      push([`${name} Bookings %`, { t: "n", z: "0.00%", f: `=B${row}/B${totalBookingsRow}` }]);

      for (const [oopType, oopValue] of Object.entries({ Card: "FALSE", OOP: "TRUE" })) {
        push([
          `${name} Bookings, ${oopType}`,
          { t: "n", f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}")` },
        ]);

        push([`${name} Bookings, ${oopType}%`, { t: "n", z: "0.00%", f: `=B${row}/B${totalRow}` }]);
        push([
          `${name} Bookings, ${oopType}, none`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${userUnmatch},"FALSE",${matchGood},"FALSE",${matchPerfect},"FALSE",${matchPromote},"FALSE")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, none%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, good`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${userUnmatch},"FALSE",${matchGood},"TRUE",${matchPerfect},"FALSE",${matchPromote},"FALSE")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, good%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, perfect`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${userUnmatch},"FALSE",${matchGood},"FALSE",${matchPerfect},"TRUE")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, perfect%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, promoted`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${userUnmatch},"FALSE",${matchPerfect},"TRUE",${matchPromote},"TRUE")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, promoted%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, user unmatched`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${userUnmatch},"TRUE")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, user unmatched%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, conflicting one`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${numConflicting},"=1")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, conflicting one%`, Metrics.percent(row, totalRow)]);
        push([
          `${name} Bookings, ${oopType}, conflicting many`,
          {
            t: "n",
            f: `=COUNTIFS(${bookingType},"${type}",${isOOP},"${oopValue}",${numConflicting},">1")`,
          },
        ]);
        push([`${name} Bookings, ${oopType}, conflicting many%`, Metrics.percent(row, totalRow)]);
      }
    }

    const formulasheet = XLSX.utils.aoa_to_sheet(formulas);
    formulasheet["!cols"] = [{ wpx: 225 }, { wpx: 125 }];

    const datasheet = XLSX.utils.json_to_sheet(data);
    datasheet["!cols"] = [
      { wpx: 75 },
      { wpx: 75 },
      { wpx: 50 },
      { wpx: 50 },
      { wpx: 100 },
      { wpx: 50 },
      { wpx: 75 },
      { wpx: 75 },
      { wpx: 50 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
      { wpx: 100 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, formulasheet, metricsSheetName);
    XLSX.utils.book_append_sheet(workbook, datasheet, dataSheetName);

    const fileName = `BookingMetrics_${DateTime.fromJSDate(startDate).toFormat(
      "yyyy-MM-dd",
    )}-${DateTime.fromJSDate(endDate).toFormat("yyyy-MM-dd")}.xlsx`;

    ctx.logger.info(`Writing local file: ${fileName}`);
    XLSX.writeFile(workbook, fileName, { compression: true });
  }
}

if (require.main === module) {
  const env = "prod";
  const ctx = getCtx(undefined, undefined, loadConfig(env), {
    MongoInstance: new MongoInstance(undefined, "Center"),
    s3UtilsV2: new S3UtilsV2(),
  });
  ctx.env = env;

  const main = async () => {
    const today = DateTime.now().setZone("America/Los_Angeles").startOf("day");
    const startDate = today.plus({ days: -8 }).toJSDate();
    const endDate = today.plus({ days: -1 }).toJSDate();

    // const centerProdOrgID = "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4";
    await Metrics.generateBookingMetrics({
      ctx,
      orgIDs: [
        /* centerProdOrgID */
      ],
      startDateInput: startDate,
      endDateInput: endDate,
    });

    process.exit(0);
  };

  void main();
}
