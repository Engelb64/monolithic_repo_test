console.error("Account 594264067293 no longer exists. This script needs to be updated/deleted.");

process.exit(1);

/*
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

const fs = require("fs").promises;
const AWS = require("aws-sdk");
const options = require("../../options.json");

const credentials = new AWS.SharedIniFileCredentials({
  profile: "594264067293_mcpp-developer-admin",
});
AWS.config.credentials = credentials;

const s3 = new AWS.S3({ region: "us-west-2" });
const bucket = "corpay-acx-bucket-594264067293";
const acxDate = options.acxDate;
if (!acxDate) {
  console.log(`acxDate is required`);
  process.exit();
}

const path = `ac29/${acxDate.replace(/-/g, "/")}/`;

async function listACFiles(files = [], next = undefined) {
  const data = await s3
    .listObjects({
      Bucket: bucket,
      Prefix: path,
      Marker: next,
    })
    .promise();

  const newFiles = (data.Contents || []).map((obj) => obj.Key);
  files = files.concat(newFiles);
  if (newFiles.length === 1000) {
    return listACFiles(files, newFiles[999]);
  }

  return files;
}

async function downloadAC29Files() {
  const keys = await listACFiles();
  console.log(`total objects to download - ${keys.length}`);

  while (keys.length > 0) {
    const key = keys.pop();
    console.log(`downloading file ${key}, remains ${keys.length}`);
    const object = await s3.getObject({ Bucket: bucket, Key: key }).promise();

    try {
      await fs.mkdir(`${__dirname}/data/ac29`);
    } catch (e) {
      // probably already there
    }

    await fs.writeFile(`${__dirname}/data/ac29/${key.replace(path, "")}`, object.Body);
  }
}

downloadAC29Files()
  .then()
  .catch((e) => console.log(e));
*/
