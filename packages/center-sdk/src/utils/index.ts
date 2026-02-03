import { rmSync } from "fs";
import chromium from "@sparticuz/chromium-min";
import puppeteer from "puppeteer-core";

import { ApiResponse, Utils, type IContext } from "@core/common";

type ToggleOrgToggleInput = {
  enabled: boolean;
  orgID: string;
  toggleID: string;
};

const ParsingOutput = {
  pdf: "pdf",
  png: "png",
} as const;

export class UtilsService {
  static toggleOrgToggle(
    ctx: IContext,
    { orgID, toggleID, enabled }: ToggleOrgToggleInput,
  ): Promise<ApiResponse> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "PATCH",
      "/v3.0/toggles/{toggleID}/{orgID}",
      ctx,
    );
    request.pathParams = {
      toggleID,
      orgID,
    };
    request.body = {
      enabled,
    };
    return request.send();
  }

  static provisionSyntheticCard(ctx: IContext, cardReferenceID: string): Promise<ApiResponse> {
    const request = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/card/{cardToken}/provision",
      ctx,
    );

    request.pathParams = {
      cardToken: cardReferenceID,
    };

    return request.send();
  }

  static async createFromHTML({
    ctx,
    html,
    type,
    screenshotElement,
  }: {
    html: string;
    type: string;
    ctx?: IContext;
    screenshotElement?: string;
  }): Promise<any> {
    if (!html) throw new Error("Missing html.");
    /*
			Puppeteer and Chromium are tricky to get working reliably.
			So only change this code if you know what you're doing.

			AWS Lambda layer is added as per readme on
            https://www.npmjs.com/package/@sparticuz/chromium-min
		 */

    let chromeTmpDataDir: string | null = null;

    try {
      const args = [
        ...chromium.args,
        "--disable-features=AudioServiceOutOfProcess",
        "--disable-gpu",
        "--disable-software-rasterize",
        "--disable-dev-shm-usage",
      ];

      const options = {
        args,
        defaultViewport: chromium.defaultViewport,
        executablePath: await chromium.executablePath("/opt/chromium/bin"),
        headless: true,
        dumpio: true,
      };

      const browser = await puppeteer.launch(options);
      ctx?.logger.verbose("Browser launched.", options);

      const chromeSpawnArgs = browser.process()?.spawnargs;
      const userDataDirArgument = chromeSpawnArgs?.find((arg) =>
        arg.startsWith("--user-data-dir="),
      );

      if (userDataDirArgument) {
        chromeTmpDataDir = userDataDirArgument.replace("--user-data-dir=", "");
      }

      const page = await browser.newPage();
      page.setDefaultNavigationTimeout(60000);
      await page.setContent(html, { waitUntil: "networkidle0" });
      ctx?.logger.verbose(`Page content set to ${type} from html.`);

      switch (type) {
        case ParsingOutput.pdf: {
          await page.emulateMediaType("screen");
          return await page.pdf({ format: "a4" });
        }
        case ParsingOutput.png: {
          await page.setViewport({ width: 800, height: 800, deviceScaleFactor: 2 });

          if (screenshotElement) {
            const screenshot = await page.$(screenshotElement);
            if (!screenshot) {
              throw new Error("ScreenshotArea element not found.");
            }
            const bounding_box = await screenshot.boundingBox();
            if (!bounding_box) {
              throw new Error("Bounding box for specified element cannot be found.");
            }
            return await screenshot.screenshot({
              type: "png",
              clip: {
                x: Math.ceil(bounding_box.x),
                y: Math.ceil(bounding_box.y),
                width: Math.ceil(bounding_box.width),
                height: Math.ceil(bounding_box.height),
              },
            });
          } else {
            return await page.screenshot({
              type: "png",
            });
          }
        }
        default: {
          ctx?.logger.error(`Invalid ${type} format to create from html`);
          throw new Error("Invalid format to create from html");
        }
      }
    } catch (error) {
      // @ts-expect-error TS18046
      const { message } = error;
      if (message) {
        ctx?.logger.error(`Failed to convert HTML to ${type}: ${message}`, { error });
      } else {
        ctx?.logger.error(`Failed to convert HTML to ${type}.`, { error });
      }
      return ApiResponse.serverError(`Failed to convert HTML to ${type}.`);
    } finally {
      try {
        if (chromeTmpDataDir) {
          rmSync(chromeTmpDataDir, { recursive: true, force: true });
        }
      } catch (error) {
        ctx?.logger.error("Failed to clear chrome tmp directory.", error);
      }
    }
  }
}
