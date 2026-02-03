import { Octokit } from "@octokit/core";
import * as aws from "aws-sdk";
import * as xl from "excel4node";
import _ from "lodash";
import * as semver from "semver";

import { HttpClient } from "@core/common";

import { fetchK8sVersions } from "./k8s";
import * as services from "./services.json";

const env = process.env.TSID_ENVIRONMENT ?? "dev";
const cloudServiceHistoryPageID = 165675051;

let config;
let octokit;

type Versions = {
  prod: string;
  stage: string;
};

const lambda = new aws.Lambda({ region: "us-west-2" });
const workbook = new xl.Workbook();
const sheet = workbook.addWorksheet("Sheet 1");

const getNumber = (text: string, startText: string, textLength = startText.length) => {
  const index = text.indexOf(startText) + textLength;
  const substring = text.slice(index, text.length);

  let number = "";

  for (const char of substring) {
    if (/^\d+$/.test(char)) number += char;
    else break;
  }

  return number;
};

async function getConfig(): Promise<string> {
  const name = env === "prod" ? "tsid-prod" : `cid-${env}`;
  const params = {
    Bucket: `${name}-config-bucket-cd665cef-e301-4cad-92df-ad1468cb3ec4/log-filter`,
    Key: "jira-config.json",
  };
  const s3 = new aws.S3({ region: "us-west-2" });

  const data = await s3.getObject(params).promise();
  if (!data.Body) throw new Error("Cannot get config");
  const jiraConfig: string = JSON.parse((data.Body as Buffer).toString());

  return jiraConfig;
}

export async function sleep(duration: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, duration);
  });
}

export async function withRetry(fn, retryNum = 3) {
  let success = false;
  let response;
  let retried = false;
  let retry = retryNum;
  do {
    await fn()
      .then((result) => {
        success = true;
        response = result;
      })
      .catch(async (ex) => {
        let beingThrottled = ex.statusCode == 429;
        if (ex.statusCode == 400) {
          beingThrottled = ex.originalError.code == "Throttling";
        }
        if (beingThrottled) {
          retried = true;
          console.warn(`being throttled by aws.... ${JSON.stringify(ex)} ${retry} retries left`);
          await sleep(2000);
        } else {
          if (ex.statusCode != 404) {
            console.error(ex);
          }
          retry = 0;
        }
      });
  } while (!success && --retry >= 0);
  if (retried) {
    if (success) {
      console.log("retry successful");
    } else {
      console.error("retry failed - verify service state");
    }
  }
  return response;
}

async function fetchLambdaVersions(service: string) {
  const versions: Versions = {
    stage: "",
    prod: "",
  };
  const envs = ["stage", "prod"];

  for (const e of envs) {
    const configFile = await withRetry(async () => {
      return lambda
        .getFunctionConfiguration({
          FunctionName: `${service}-v3-0-${e}`,
          Qualifier: "stable",
        })
        .promise();
    });

    let serviceVersion = "";
    const description = configFile.Description;
    const output = description.match(/\((v.*)\)$/);
    const version = output && output.length > 1 ? output[1] : "";

    if (semver.valid(version)) {
      let patch = semver.patch(version);
      if (semver.prerelease(version)) {
        patch = patch - 1;
      }
      serviceVersion = patch.toString();
    }

    versions[e] = serviceVersion;
  }

  return versions;
}

async function fetchCommits(service: string, untilVersion: string, page = 1) {
  if (untilVersion === "latest" || !untilVersion) return [];

  console.log(`retrieving commits for ${service} until version ${untilVersion} in page ${page}`);
  const response = await withRetry(async () => {
    return await octokit.request("GET /repos/{owner}/{repo}/commits?path={path}&sha={sha}", {
      owner: "touchstone-id",
      repo: "cloud",
      path: `services/${service}`,
      sha: "develop",
      page,
    });
  });

  let commits: { author?; jira?; mergeTitle?; message?: string }[] = [];

  let reachedTargetVersion = false;
  for (const commit of response.data ?? []) {
    if (commit.message.startsWith(`Jenkins deploy ${service} to 3.0.`)) {
      const version = getNumber(commit.message, "3.0.");

      console.log(`considering commit ${commit.message} with ${version}`);
      if (Number.parseInt(version) <= Number.parseInt(untilVersion)) {
        reachedTargetVersion = true;
        break;
      }
    } else if (commit.message === `Publish ${service}-${untilVersion}`) {
      reachedTargetVersion = true;
      break;
    } else {
      // @ts-expect-error TS2531
      const [message] = /.*/.exec(commit.message);

      let mergeTitle;

      if (message.toLowerCase().startsWith("merge pull request #")) {
        const number = getNumber(message, "#");
        const result = await withRetry(async () => {
          return await octokit.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
            owner: "touchstone-id",
            repo: "cloud",
            pull_number: number,
          });
        });

        mergeTitle = result.data.title;
      }

      commits.push({
        message,
        author: commit.author.name,
        mergeTitle,
      });
    }
  }

  if (!reachedTargetVersion && response.statusCode == 200) {
    const logEntry = JSON.stringify(_.omit(response, ["items"]));
    console.log(`getting next page for ${logEntry}`);
    await sleep(2000);
    const nextCommits = await fetchCommits(service, untilVersion, page + 1);
    commits = [...commits, ...nextCommits];
  }

  return commits;
}

function fetchJiras(commits) {
  const jiras = new Map();

  console.log(`fetching jiras for ${commits.length} commits`);
  for (const commit of commits) {
    let message = commit.message.toLowerCase();

    if (commit.mergeTitle) message = commit.mergeTitle.toLowerCase();

    if (message.startsWith("jenkins deploy")) continue;

    let key = "";
    let number = "";

    const codes = ["cv3", "trav"];

    for (const code of codes) {
      if (message.includes(code)) {
        key += `${code}-`;
        number = getNumber(message, code, code.length + 1);

        break;
      }
    }

    key += number;
    key = key.toUpperCase();

    if (number === "") {
      commit.jira = "NOT_FOUND";
    } else {
      const jira = `${config.url}/browse/${key}`;

      if (!jiras.has(jira)) {
        const status = "Closed";

        jiras.set(jira, status);
      }
    }
  }

  return jiras;
}

function writeSheet() {
  const bold = workbook.createStyle({
    font: {
      bold: true,
    },
  });
  sheet.column(1).setWidth(30);
  sheet.column(4).setWidth(40);
  sheet.column(5).setWidth(60);
  sheet.column(6).setWidth(1000);

  sheet.cell(1, 1).string("Service").style(bold);
  sheet.cell(1, 2).string("Stage").style(bold);
  sheet.cell(1, 3).string("Prod").style(bold);
  sheet.cell(1, 4).string("Closed JIRAs").style(bold);
  sheet.cell(1, 5).string("Open JIRAs").style(bold);
  sheet.cell(1, 6).string("No JIRA commits").style(bold);

  workbook.write("Excel.xlsx");
}

const getBody = (rows: string) =>
  `<table data-layout="full-width" ac:local-id="079b41fe-6b92-4e0e-b61c-92a752d4a690"><colgroup><col style="width: 149.67px;" /><col style="width: 56.0px;" /><col style="width: 48.0px;" /><col style="width: 238.34px;" /></colgroup><tbody><tr><th><p><strong>Service</strong></p></th><th><p><strong>Stage</strong></p></th><th><p><strong>Prod</strong></p></th><th><p><strong>Jiras</strong></p></th></tr>${rows}</tbody></table><p />`;

const getRow = ({
  service,
  stage,
  prod,
  jiras,
}: {
  jiras: string;
  prod: string;
  service: string;
  stage: string;
}) => {
  return `<tr><td><p>${service}</p></td><td><p>${stage}</p></td><td><p>${prod}</p></td><td><p>${jiras}</p></td></tr>`;
};

export async function saveNotesToConfluence(name?: string) {
  config = await getConfig();
  octokit = new Octokit({ auth: config.githubToken });

  const rows: string[] = [];

  const servicesArray = [...services.lambdas, ...services.k8s.map((e) => e.name)];

  for (let i = 0; i < servicesArray.length; i++) {
    const service = servicesArray[i];
    if (!service) throw new Error("Service cannot be found");

    console.log(`Getting data for ${service}. ${i + 1} out of ${servicesArray.length}`);

    try {
      const isLambda = services.lambdas.includes(service);

      const versions = isLambda
        ? await fetchLambdaVersions(service)
        : await fetchK8sVersions(service);

      if (versions.prod == versions.stage) {
        console.log(`skipping service ${service} that is up to date`);
        continue;
      }

      if (versions.prod !== 0) {
        // @ts-expect-error TS2532
        const github = isLambda ? service : services.k8s.find((e) => e.name === service).github;
        const commits = await fetchCommits(github, versions.prod.toString());
        const jiras = fetchJiras(commits);

        const closedJiras = [...jiras]
          .filter(([, value]) => value === "Closed")
          .map(([key, value]) => `<code>${value}</code> <a href="${key}">${key}</a>`);
        const openJiras = [...jiras]
          .filter(([, value]) => value !== "Closed")
          .map(([key, value]) => `<code>${value}</code> <a href="${key}">${key}</a>`);
        const jirasText = [...openJiras, ...closedJiras].join(",<br />");
        const row = getRow({
          service,
          stage: versions.stage.toString(),
          prod: versions.prod.toString(),
          jiras: jirasText,
        });
        rows.push(row);
      }
    } catch {
      console.error(`failed retrieving data for ${service}`);
    }
  }
  console.log("service data collected");

  console.log("retrieving latest version of confluence page");
  const body = getBody(rows.join(""));

  const axiosConfig = {
    auth: {
      username: config.confluenceUsername,
      password: config.confluencePassword,
    },
  };

  let latestVersion = 0;

  const httpClient = new HttpClient();

  try {
    const response = await httpClient.get(
      `https://centerid.atlassian.net/wiki/rest/api/content/${config.releaseNotesPageId}?expand=version`,
      axiosConfig,
    );

    latestVersion = response.data.version.number;
    console.log(`latest version of confluence page is ${latestVersion}`);
  } catch (err) {
    console.log(err);
  }

  // saving to default page
  if (name) {
    try {
      console.log(`generating Release Notes page: ${name}`);
      const data = {
        title: name,
        version: {
          number: 1,
        },
        ancestors: [{ id: cloudServiceHistoryPageID }],
        type: "page",
        space: {
          key: "tsidcloud",
        },
        body: {
          storage: {
            value: body,
            representation: "storage",
          },
        },
      };

      await httpClient.post(
        "https://centerid.atlassian.net/wiki/rest/api/content/?expand=body.storage",
        data,
        axiosConfig,
      );
    } catch (err) {
      console.log(err);
      throw err;
    }
  } else {
    try {
      console.log("no name provided - generating as Release Notes");
      const data = {
        title: "Release Notes",
        version: {
          number: latestVersion + 1,
        },
        ancestors: [{ id: cloudServiceHistoryPageID }],
        type: "page",
        body: {
          storage: {
            value: body,
            representation: "storage",
          },
        },
      };

      await httpClient.put(
        `https://centerid.atlassian.net/wiki/rest/api/content/${config.releaseNotesPageId}?expand=body.storage`,
        data,
        axiosConfig,
      );
    } catch (err) {
      console.log(err);
      throw err;
    }
  }
}

export async function saveNotesToLocalFile() {
  config = await getConfig();
  octokit = new Octokit({ auth: config.githubToken });

  const servicesArray = [...services.lambdas, ...services.k8s.map((e) => e.name)];

  for (let i = 0; i < servicesArray.length; i++) {
    const service = servicesArray[i];
    if (!service) throw new Error("Service cannot be found");

    console.log(`Getting data for ${service}. ${i + 1} out of ${servicesArray.length}`);

    const isLambda = services.lambdas.includes(service);

    const versions = isLambda
      ? await fetchLambdaVersions(service)
      : await fetchK8sVersions(service);

    if (versions.prod == versions.stage) {
      console.log(`skipping service ${service} that is up to date`);
      continue;
    }

    if (versions.prod !== 0) {
      // @ts-expect-error TS2532
      const github = isLambda ? service : services.k8s.find((e) => e.name === service).github;
      const commits = await fetchCommits(github, versions.prod.toString());
      const jiras = fetchJiras(commits);

      sheet.cell(i + 2, 1).string(service);
      sheet.cell(i + 2, 2).string(versions.stage.toString());
      sheet.cell(i + 2, 3).string(versions.prod.toString());

      const style = workbook.createStyle({
        alignment: {
          wrapText: true,
        },
      });
      const closedJiras = [...jiras]
        .filter(([, value]) => value === "Closed")
        .map(([key]) => key)
        .join(",\n");
      const openJiras = [...jiras]
        .filter(([, value]) => value !== "Closed")
        .map(([key, value]) => `${key} [${value}]`)
        .join(",\n");
      sheet
        .cell(i + 2, 4)
        .string(closedJiras)
        .style(style);
      sheet
        .cell(i + 2, 5)
        .string(openJiras)
        .style(style);

      const noJiraCommits = commits
        .filter((commit) => commit.jira === "NOT_FOUND")
        .map((commit) => `${commit.message} by ${commit.author}`)
        .join(",\n");

      sheet
        .cell(i + 2, 6)
        .string(noJiraCommits)
        .style(style);
    }
  }

  writeSheet();
}
