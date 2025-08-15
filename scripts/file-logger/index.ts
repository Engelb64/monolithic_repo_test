import fs from "fs";

let config = {
  logFileName: `log-${Date.now()}.txt`,
  isFileLogsAllowed: true,
};

export const setLoggerConfig = (newConfig) => {
  config = { ...config, ...newConfig };
};

export const logger = (str1 = "", str2 = "", isError = false) => {
  let data = str1 + "\n";
  if (str2) data += str2 + "\n";
  if (isError) {
    data = "ERROR: " + data;
    console.error(data);
  } else {
    console.log(data);
  }
  if (config.isFileLogsAllowed) {
    fs.writeFile(config.logFileName, data, { flag: "a+" }, (err) => {
      if (err) {
        console.error("File update failed", err);
      }
    });
  }
};
