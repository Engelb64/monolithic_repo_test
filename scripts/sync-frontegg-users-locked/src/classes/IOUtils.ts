import * as fs from "fs";
import path from "node:path";

export class IOUtils {
  public static getInputJson(): Record<string, object | string> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return
      return JSON.parse(fs.readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
    } catch (err) {
      console.error("Please provide input.json file with configuration.");
      throw err;
    }
  }

  public static saveToFile(data: object | string, outputPath: string, fileName: string): void {
    const outputDir = path.resolve(__dirname, outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filePath = path.join(outputDir, fileName);
    const content = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    fs.writeFileSync(filePath, content);
    console.log(`Saved data to ${filePath}`);
  }

  public static loadData<T>(filePath: string): T {
    const dataRaw = fs.readFileSync(path.resolve(__dirname, filePath), "utf8");
    return JSON.parse(dataRaw) as T;
  }
}
