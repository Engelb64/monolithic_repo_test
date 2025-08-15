import aws from "aws-sdk";
import parseArgs from "minimist";

import { CardProgramType } from "@core/cards-sdk";
import { Env } from "@core/common";

import { JobStatus, ScheduledJobType, type IStatementJob } from "../validators";

const usage = function () {
  console.log();
  console.log("-----------------------------------------------------");
  console.log("statement job starter");
  console.log("-----------------------------------------------------");
  console.log();
  console.log("start-remote-job.js [options]");
  console.log();
  console.log("--env [dev* | stage | prod]");
  console.log("--format [pdf | csv | concurExtract]");
  console.log();
  console.log("PDF statement job required options:");
  console.log("--orgid <string>");
  console.log("--period <string>");
  console.log("CSV statement job required options:");
  console.log("--orgid <string>");
  console.log("--period <string>");
  console.log("ConcurExtract job required options:");
  console.log("--orgid <string>");
  console.log("--from <string>");
  console.log("--to <string> is optional");
  console.log();
  console.log("-----------------------------------------------------");
};

const validateUserInput = (parsed: any) => {
  if (!parsed.orgid) {
    console.log("\n ERROR! Orgid (--orgid) value is required");
    usage();
  }

  if (parsed.format) {
    if (parsed.format === "pdf") {
      if (!parsed.yearAndMonth) {
        console.log("\n ERROR! yearAndMonth (--yearAndMonth) value is required");
      }
    } else if (parsed.format === "csv") {
      if (!parsed.yearAndMonth) {
        console.log("\n ERROR! yearAndMonth (--yearAndMonth) value is required");
      }
    } else if (parsed.format === "concurExtract" && !parsed.from) {
      console.log("\n ERROR! From (--from) value is required, example --from 2018-05-01T23:59:59");
    }
  } else {
    console.log("\n ERROR! Format (--format) value is required");
    usage();
  }

  return 0;
};

const getSQSJobURLInside = (env: string) => {
  // STAGE SQS - "https://sqs.us-west-2.amazonaws.com/662186375892/tsid-stage-job-in-queue-d316e-7831-4485-b9cd-cc9a6f00ed59"
  // DEV SQS - "https://sqs.us-west-2.amazonaws.com/185531107109/tsid-dev-job-in-queue-d316e-7831-4485-b9cd-cc9a6f00ed59"
  // "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-job-in-queue-d316e-7831-4485-b9cd-cc9a6f00ed59",

  let sqsJobUrl = "";
  if (env === "prod") {
    sqsJobUrl =
      "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-prod-job-in-queue-v3-e427e-8942-4485-b9cd";
  } else if (env === "dev") {
    sqsJobUrl =
      "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-dev-job-in-queue-v3-e427e-8942-4485-b9cd";
  } else if (env === "stage") {
    sqsJobUrl =
      "https://sqs.us-west-2.amazonaws.com/563373298995/tsid-stage-job-in-queue-v3-e427e-8942-4485-b9cd";
  }

  return sqsJobUrl;
};

const getSubtypeFrom = (format: string) => {
  let subType = "";

  switch (format) {
    case "csv":
    case "pdf":
      subType = "orgMonthly";
      break;
    case "concurExtract":
      subType = "orgDaily";
      break;
  }
  return subType;
};

const go = function (parsed: any) {
  const env = parsed.env ?? "dev";

  console.log("current env: " + env);

  if (validateUserInput(parsed) != 0) {
    return 1;
  }

  const jobInfo: IStatementJob = {
    //ID: "cjdlmv6h00000fmqj8z4f6pzg",
    type: ScheduledJobType.statements,
    env: parsed?.env ?? Env.stage,
    subType: getSubtypeFrom(parsed.format),
    compositeKey: "", // placeholder
    status: JobStatus.active,
    orgID: parsed.orgid,
    cardProgramType: CardProgramType.debit,
    format: parsed.format,
    yearAndMonth: parsed?.yearAndMonth ?? "",
    from: parsed?.from ?? "",
    to: parsed?.to ?? new Date().toISOString(),
    timeStamp: new Date().toISOString(),
    template: "statement_en-US-v3.0",
  };
  jobInfo.compositeKey = `${jobInfo.status}|${jobInfo.type}|${jobInfo.subType}`;

  // schedule the job
  const sqsIn = new aws.SQS({ region: "us-west-2" });
  sqsIn.sendMessage(
    {
      QueueUrl: getSQSJobURLInside(env),
      MessageBody: JSON.stringify(jobInfo),
    },
    (err, result) => {
      if (err) {
        return console.log("failed to send message " + err?.message);
      }

      console.log("message deployed. Time:" + new Date().toLocaleString());
      return console.log("message deployed - messageID is:" + result.MessageId);
    },
  );
};

go(parseArgs(process.argv.slice(2)));
