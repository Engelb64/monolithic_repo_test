import { getHttpClient, loadConfig, S3UtilsV2, type IContext } from "@core/common";

type JiraConfig = {
  bugIssueTypeId: string;
  password: string;
  projectId: string;
  sprintId: string;
  url: string;
  username: string;
};

type JiraIssueResponse = {
  id: string;
  key: string;
  self: string;
};

const CONFIG_FILE_NAME = "jira-config.json";
const CONFIG_FILE_PATH = "/log-filter";

export class Jira {
  private static config: JiraConfig;

  private static async getConfig(ctx: IContext): Promise<any> {
    if (!Jira.config) {
      const config = loadConfig(ctx.env);
      const dir = config.buckets?.config + CONFIG_FILE_PATH;
      const s3 = new S3UtilsV2(ctx);

      try {
        Jira.config = await s3.readJSONFile(dir, CONFIG_FILE_NAME);
      } catch (err) {
        ctx.logger.error("Error occurred while reading" + CONFIG_FILE_NAME, err);
      }
    }

    return Jira.config;
  }

  /**
   * Returns created issue url
   * @param ctx The context
   * @param summary The title of issue
   * @param description The description of issue
   */
  static async createIssue(
    ctx: IContext,
    summary: string,
    description: string,
  ): Promise<string | undefined> {
    // Get Jira's config from S3 bucket once
    const config = await Jira.getConfig(ctx);

    if (!config) {
      return;
    }

    const axiosConfig = {
      auth: {
        username: config.username,
        password: config.password,
      },
    };

    const httpClient = getHttpClient(ctx);

    // Create the issue in Jira
    const response = await httpClient.post(
      `${config.url}/rest/api/2/issue/`,
      {
        fields: {
          project: {
            id: config.projectId,
          },
          summary,
          description,
          issuetype: {
            id: config.bugIssueTypeId,
          },
        },
      },
      axiosConfig,
    );
    const issue = response.data as JiraIssueResponse;

    // Move issue to specific sprint board
    await httpClient.post(
      `${config.url}/rest/agile/1.0/sprint/${config.sprintId}/issue`,
      {
        issues: [issue.id],
      },
      axiosConfig,
    );

    return `${config.url}/browse/${issue.key}`;
  }
}
