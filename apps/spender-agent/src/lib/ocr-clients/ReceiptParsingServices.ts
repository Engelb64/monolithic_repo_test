import _ from "lodash";

import type { IContext } from "@core/common";

import { OCRThirdPartyConfig } from "../OCRThirdPartyConfig";
import MockReceiptParser from "./MockReceiptParser";
import PDFtoText from "./PDFtoText";
import type ReceiptParsingService from "./ReceiptParsingService";
import Tabscanner from "./Tabscanner";

const ServiceMap = {
  mock: MockReceiptParser,
  pdf2text: PDFtoText,
  tabscanner: Tabscanner,
};

export default class ReceiptParsingServices {
  static async getService(name: string, ctx: IContext): Promise<ReceiptParsingService> {
    if (!name) throw new Error("Missing name.");

    const config: any = await OCRThirdPartyConfig.config(ctx);

    const service = _.get(ServiceMap, name);
    if (service) {
      return new service(config);
    } else {
      throw new Error("Invalid receipt parsing service name.");
    }
  }
}
