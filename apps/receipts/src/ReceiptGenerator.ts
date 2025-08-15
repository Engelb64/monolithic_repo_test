import {
  ReceiptTypes,
  type FuelSummary,
  type IAirfareDetails,
  type IMerchantData,
  type IReceiptData,
  type ISmartReceiptsRecord,
  type ITravelData,
  type IVehicleDetailsSummary,
} from "@core/center-sdk";
import { DateTime, type IContext } from "@core/common";

import {
  bottomDiv,
  headerHtml,
  paymentAmountLine,
  paymentInfoLine,
  standardDiv,
  subsectionHeader,
  tableHead,
  tableItem,
} from "./HTMLtemplates";

const formatTime = (time) => DateTime.fromISO(time).toFormat("T");
const formatDate = (date) => DateTime.fromISO(date).toFormat("DD");
export class ReceiptGenerator {
  public static generateReceiptHTML(
    ctx: IContext,
    smartReceiptRecord: ISmartReceiptsRecord,
  ): string {
    if (!smartReceiptRecord.receiptData || !smartReceiptRecord.merchantData) {
      throw new Error("Receipt cannot be generated");
    }

    const {
      receiptData,
      merchantData,
      firstName,
      lastName,
      internalTransactionNumber,
      transactionDateTime,
      hasForex,
      last4,
      travelData,
      fuelData,
      currencyCode,
      receiptType,
      location,
      merchant,
    } = smartReceiptRecord;

    const header = ReceiptGenerator.generateHeader(ctx.env);
    const cardholder = `${firstName} ${lastName?.slice(0, 1)}`;
    const merchantSection = ReceiptGenerator.generateMerchantSection({
      merchantName: merchant,
      merchant: merchantData,
      type: receiptType ?? ReceiptTypes.GENERAL,
      ctx,
      location,
    });
    const currencySymbol = receiptData.forex?.billingCurrency?.symbol ?? "$";

    let itemsSection = "";
    if (receiptType === ReceiptTypes.AIRFARE) {
      if (!travelData?.airfare) {
        throw new Error("Receipt cannot be generated since airfare is missing");
      }
      itemsSection = ReceiptGenerator.generateAirfareSection(travelData.airfare, ctx.env);
    } else if (receiptType === ReceiptTypes.VEHICLE_RENTAL) {
      if (!travelData?.vehicleRental) {
        throw new Error("Receipt cannot be generated since vehicleRental is missing");
      }
      itemsSection = ReceiptGenerator.generateVehicleRentalSection(travelData.vehicleRental);
    } else if (receiptType === ReceiptTypes.FUEL) {
      if (!fuelData) {
        throw new Error("Receipt cannot be generated since fuelData is missing");
      }
      itemsSection = ReceiptGenerator.generateFuelSection(fuelData, currencySymbol);
    } else {
      itemsSection = ReceiptGenerator.generateItemsSection(receiptData, currencySymbol);
    }

    const detailsSection = ReceiptGenerator.generateDetailsSection({
      dateTime: transactionDateTime,
      trxNumber: internalTransactionNumber,
      type: receiptType ?? ReceiptTypes.GENERAL,
      travelData,
    });

    const paymentSection = ReceiptGenerator.generatePaymentSection({
      last4,
      cardholder,
      hasForex,
      receiptData,
      currencyCode: currencyCode ?? "USD",
      currencySymbol,
      env: ctx.env,
    });

    const receiptHtml =
      "<!DOCTYPE html> \
        <html lang='en'> \
          <head> \
            <link href='https://fonts.cdnfonts.com/css/whitney-2' rel='stylesheet'> \
          </head> \
          <body style='border: 1px solid; width: 400px; font-size: 12px; font-weight: 350; color: #606060; font-family: Arial, Helvetica, sans-serif;'> \
          <div style=' width: 400px; color:#212121; '>" +
      header +
      "<main style='margin: 0 16px;'>" +
      merchantSection +
      detailsSection +
      itemsSection +
      paymentSection +
      "</main></div></body></html>";

    return receiptHtml;
  }

  private static generateHeader(env: string): string {
    return headerHtml
      .replace("{{zap}}", `https://cid-${env}-merchants.s3.us-west-2.amazonaws.com/shared/zap.svg`)
      .replace(
        "{{check}}",
        `https://cid-${env}-merchants.s3.us-west-2.amazonaws.com/shared/check.svg`,
      );
  }

  private static generateMerchantSection({
    merchant,
    merchantName,
    type,
    ctx,
    location,
  }: {
    ctx: IContext;
    merchant: IMerchantData;
    type: string;
    location?: string;
    merchantName?: string;
  }): string {
    const genericLogo =
      type === ReceiptTypes.FUEL
        ? `https://cid-${ctx.env}-merchants.s3.us-west-2.amazonaws.com/shared/fuel.svg`
        : `https://cid-${ctx.env}-merchants.s3.us-west-2.amazonaws.com/shared/merchant.svg`;
    const merchantLogo = merchant.logoUri ?? genericLogo;

    let merchantHtml = `
      <div id='merchant' style='text-align: center; line-height: 16px; margin-bottom: 30px;'>
          ${
            merchant.logoUri
              ? `<img src=${merchantLogo} style='width: 32px; height: 32px; border-radius: 25px; margin-top: 24px'>`
              : `<div style='width: 32px; height: 32px; border-radius: 25px; margin: 24px auto 0; padding: 6px; background-color: #E4E7ED;'>
            <img src=${merchantLogo} style='width: 20px; height: 20px; border-radius: 10px; margin-top: 6px;'>
          </div>`
          }
          
          <div style='margin-bottom: 10px; font-weight: 375; font-size: 18px; line-height: 24px; color: #212121'>${
            merchant.name ?? merchantName
          }</div>`;
    if (merchant.addressLine1) {
      merchantHtml += `<div>${merchant.addressLine1}</div>`;
    }
    merchantHtml += `<div>${
      /\d{3}/.test(location ?? "123") ? merchant.location?.replace(/\s+/g, " ") : location
    }</div>
      </div>`;
    return merchantHtml;
  }

  private static generateDetailsSection({
    dateTime,
    trxNumber,
    type,
    travelData,
  }: {
    dateTime: string;
    trxNumber: string;
    type: string;
    travelData?: ITravelData;
  }): string {
    const [date, time] = dateTime.split(/T| /);
    const dateTimeStyled = `${formatDate(date)} ${time ? `at ${formatTime(time)}` : ""}`;
    let detailsHtml = `
      <div>
        ${subsectionHeader.replace("{{Data}}", "DETAILS")}
        <div style='line-height: 16px; padding: 8px 0'>${
          type === ReceiptTypes.AIRFARE ? "Booked on " : ""
        }${dateTimeStyled}</div>`;

    if (type === ReceiptTypes.AIRFARE) {
      detailsHtml += standardDiv.replace(
        "{{Data}}",
        `Ticket number: ${travelData?.airfare?.ticketNumber}`,
      );
      detailsHtml += bottomDiv.replace(
        "{{Data}}",
        `Passenger: ${travelData?.airfare?.passengerName}`,
      );
    } else if (type === ReceiptTypes.VEHICLE_RENTAL) {
      detailsHtml += standardDiv.replace(
        "{{Data}}",
        `Rental agreement #: ${travelData?.vehicleRental?.rentalAgreementNumber}`,
      );
      detailsHtml += standardDiv.replace(
        "{{Data}}",
        `Renter: ${travelData?.vehicleRental?.renterName}`,
      );
      detailsHtml += bottomDiv.replace(
        "{{Data}}",
        `Rental car: ${travelData?.vehicleRental?.rentalClassName}`,
      );
    } else {
      detailsHtml += bottomDiv.replace("{{Data}}", `Transaction #: ${trxNumber}`);
    }

    detailsHtml += "</div>";
    return detailsHtml;
  }

  private static generateItemsSection(receiptData: IReceiptData, currencySymbol: string): string {
    let html = `
      <table style='border-collapse: collapse;'> 
        ${tableHead.replace("{{Data}}", "QTY")}
        <tbody>`;

    for (const item of receiptData.items) {
      const replacements = {
        "{{Description}}": item.description,
        "{{Price}}": `${currencySymbol}${item.price.toFixed(2)}`,
        "{{Qty}}": item.quantity.toString() ?? "",
        "{{Amount}}": `${currencySymbol}${item.totalAmount.toFixed(2)}`,
      };
      html += tableItem.replace(
        /{{Description}}|{{Price}}|{{Qty}}|{{Amount}}/gi,
        function (matched) {
          return replacements[matched];
        },
      );
    }

    html += "</tbody></table>";
    return html;
  }

  private static generateFuelSection(fuelData: FuelSummary[], currencySymbol: string): string {
    let html = `
      <table style='border-collapse: collapse;'> 
        ${tableHead.replace("{{Data}}", (fuelData[0]?.unitOfMeasure ?? "GAL").toUpperCase())}
        <tbody>`;

    for (const item of fuelData) {
      const replacements = {
        "{{Description}}": item.type,
        "{{Price}}": `${currencySymbol}${item.unitPrice?.toFixed(3)}`,
        "{{Qty}}": item.quantity?.toFixed(3).toString() ?? "",
        "{{Amount}}": `${currencySymbol}${item.amount?.toFixed(2)}`,
      };
      html += tableItem.replace(
        /{{Description}}|{{Price}}|{{Qty}}|{{Amount}}/gi,
        function (matched) {
          return replacements[matched];
        },
      );
    }

    html += "</tbody></table>";
    return html;
  }

  private static generateAirfareSection(airfare: IAirfareDetails, env: string): string {
    const { flightLegs } = airfare;

    if (!flightLegs?.[0]) {
      throw new Error("Departure flight leg doesn't exist");
    }

    let html = `<div> ${subsectionHeader.replace("{{Data}}", " ")}`;
    for (const flightLeg of flightLegs) {
      const {
        flightNumber,
        serviceClassName,
        originAirportName,
        originAirportCode,
        departureTime,
        destinationAirportName,
        destinationAirportCode,
        arrivalTime,
        departureDate,
      } = flightLeg;

      html += standardDiv.replace("{{Data}}", `Flight #: ${flightNumber}`);
      html += standardDiv.replace("{{Data}}", `Flight date: ${formatDate(departureDate)}`);
      html += standardDiv.replace(
        "{{Data}}",
        `${originAirportName} (${originAirportCode}) &middot; ${formatTime(
          departureTime,
        )} <img src="https://cid-${env}-merchants.s3.us-west-2.amazonaws.com/shared/arrow.svg"
          style='height: 12px; width: 12px; padding-left: 2px; padding-right: 2px; padding-top: 4px;'>
          ${destinationAirportName} (${destinationAirportCode}) &middot; ${formatTime(
            arrivalTime,
          )}`,
      );
      html += bottomDiv.replace("{{Data}}", String(serviceClassName));
    }
    html += "</div>";

    return html;
  }

  private static generateVehicleRentalSection(rental: IVehicleDetailsSummary): string {
    const {
      checkoutDate,
      rentalLocationCity,
      rentalLocationCountry,
      rentalLocationState,
      returnDate,
      returnCity,
      returnCountry,
      returnState,
    } = rental;

    let html = `<div> ${subsectionHeader.replace("{{Data}}", "PICK&#8209;UP")}`;
    html += standardDiv.replace("{{Data}}", formatDate(checkoutDate));
    html += bottomDiv.replace(
      "{{Data}}",
      `${rentalLocationCity}, ${rentalLocationState}, ${rentalLocationCountry}`,
    );
    html += "</div>";
    html += `<div> ${subsectionHeader.replace("{{Data}}", "RETURN")}`;
    html += standardDiv.replace("{{Data}}", formatDate(returnDate));
    html += bottomDiv.replace("{{Data}}", `${returnCity}, ${returnState}, ${returnCountry}`);
    html += "</div>";

    return html;
  }

  private static generatePaymentSection({
    last4,
    cardholder,
    hasForex,
    receiptData,
    currencyCode,
    currencySymbol,
    env,
  }: {
    cardholder: string;
    currencyCode: string;
    currencySymbol: string;
    env: string;
    last4: string;
    receiptData: IReceiptData;
    hasForex?: boolean;
  }): string {
    return (
      " \
      <table style='margin-bottom: 16px; border-collapse: collapse;'> \
        <tbody>  \
          <thead> \
            <tr style='font-size: 10px; line-height: 10px;'> \
              <th style=' width: 171px;'></th> \
              <th style=' width: 93px'></th> \
              <th style='width: 48px;'></th> \
              <th style=' width: 55px'></th> \
            </tr> \
          </thead>" +
      ReceiptGenerator.generatePaymentAmountSection({
        receiptData,
        hasForex,
        currencySymbol,
      }) +
      ReceiptGenerator.generatePaymentInfoSection({
        last4,
        cardholder,
        hasForex,
        receiptData,
        currencyCode,
        env,
      }) +
      "</tbody></table>"
    );
  }

  private static generatePaymentAmountSection({
    receiptData,
    hasForex,
    currencySymbol,
  }: {
    currencySymbol: string;
    receiptData: IReceiptData;
    hasForex?: boolean;
  }): string {
    const format = (data) => `${currencySymbol}${data.toFixed(2)}`;

    let paymentHtml = `
      <tr style='border-top: 1px solid #A1A7B0; line-height: 32px'>
        <td colspan='1' style='text-align: left'>Subtotal</td>
        <td colspan='4' style='text-align: right'>${format(receiptData.subTotal)}</td>
      </tr>`;

    if (receiptData.fees?.length) {
      let fees = 0;
      for (const item of receiptData.fees) {
        fees += item.amount;
      }
      paymentHtml += paymentAmountLine
        .replace("{{Name}}", "Fees")
        .replace("{{Data}}", format(fees));
    }
    if (receiptData.totalTaxAmount) {
      paymentHtml += paymentAmountLine
        .replace("{{Name}}", "Taxes")
        .replace("{{Data}}", format(receiptData.totalTaxAmount));
    }
    if (receiptData.tip) {
      paymentHtml += paymentAmountLine
        .replace("{{Name}}", "Tips")
        .replace("{{Data}}", format(format(receiptData.tip)));
    }

    // ADD currency sign
    paymentHtml += hasForex
      ? `<tr style='border-top: 1px solid #A1A7B0; line-height: 24px; color: #212121'>
      <td colspan='1' style='text-align: left; padding-top: 12px; font-size: 16px;'>Total</td>
      <td colspan='4' style='text-align: right; padding-top: 12px; font-size: 16px;'>${
        receiptData.forex?.billingCurrency?.symbol
      }${receiptData.totalAmount.toFixed(2)} ${receiptData.forex?.billingCurrency?.name}</td>
    </tr>
    <tr style=' border-bottom: 1px solid #E4E7ED; line-height: 24px; color: #212121'>
      <td colspan='4' style='text-align: right; padding-bottom: 12px; font-size: 16px;'>(${
        receiptData.forex?.originatingCurrency?.symbol
      }${(receiptData.forex?.originatingCurrency?.amountTotal || 0 / 100).toFixed(
        2,
      )} ${receiptData.forex?.originatingCurrency?.name})</td>
    </tr>`
      : `<tr style='border-top: 1px solid #A1A7B0; border-bottom: 1px solid #E4E7ED; line-height: 24px; color: #212121'>
        <td colspan='1' style='text-align: left; padding: 12px 0px; font-size: 16px;'>Total</td>
        <td colspan='4' style='text-align: right; padding: 12px 0px; font-size: 16px;'>${format(
          receiptData.totalAmount,
        )}</td>
      </tr>`;

    return paymentHtml;
  }

  private static generatePaymentInfoSection({
    last4,
    cardholder,
    hasForex,
    receiptData,
    currencyCode,
    env,
  }: {
    cardholder: string;
    currencyCode: string;
    env: string;
    last4: string;
    receiptData: IReceiptData;
    hasForex?: boolean;
  }): string {
    let paymentHtml = `
      <tr style='line-height: 24px'>
        <td colspan='1' style='text-align: left; padding-top: 16px'>Payment</td>
          <td colspan='4' style='text-align: right; padding-top: 16px'>Mastercard (...${last4}) 
            <img src="https://cid-${env}-merchants.s3.us-west-2.amazonaws.com/shared/mc.png"
              style='height: 17px; width: 23px; float:right; padding-left: 4px; padding-top: 4px;'>
          </td>
      </tr>
      ${paymentInfoLine.replace("{{Name}}", "Cardholder").replace("{{Data}}", cardholder)}
      ${paymentInfoLine.replace("{{Name}}", "Currency").replace("{{Data}}", currencyCode)}
    `;

    if (hasForex) {
      paymentHtml += paymentInfoLine
        .replace("{{Name}}", "Exchange rate used")
        .replace(
          "{{Data}}",
          `1 ${
            receiptData.forex?.billingCurrency?.name
          } = ${receiptData.forex?.exchangeRate?.toFixed(5)} ${
            receiptData.forex?.originatingCurrency.name
          }`,
        );
    }

    return paymentHtml;
  }
}
