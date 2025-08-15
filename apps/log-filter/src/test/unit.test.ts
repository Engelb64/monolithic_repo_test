import fs from "fs";
import _ from "lodash";
import { describe, expect, it } from "vitest";

import { SlackReporter } from "../Slack";
import slackFilters from "./slack-error-reporting.json";

export function loadJSON(filePath: string): any {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const apiResponseLog = loadJSON(__dirname + `/apiResponseBody.json`);

describe("LogFilter Unit Tests", function () {
  it("convert string body", async () => {
    const parsedEntry = _.cloneDeep(apiResponseLog);
    expect(_.isString(parsedEntry.meta.body)).to.be.true;
  });

  it("config files contain valid JSON", async () => {
    for (const configEnv of ["prod", "stage"]) {
      for (const configFile of ["metrics-filter.json", "slack-error-reporting.json"]) {
        // We need to check back in the src directory because these
        // files aren't actually installed to dist/ (we don't want them
        // to be part of the deployed package and get confused with the
        // canonical versions loaded from s3).
        loadJSON(__dirname + `/configs/${configEnv}/${configFile}`);
      }
    }
  });

  it("compare function is robust to various input", async () => {
    const messages = [
      "(eecba92f-433e-4f3b-8c03-0a68c6557b75) Successfully completed execution",
      "(eecba92f-433e-4f3b-8c03-0a68c6557b75) AWS Integration Endpoint RequestId : 1a496bb5-0fa9-42e3-9412-78df8125085d",
      '{"logTime":"2023-02-22T14:45:43.368Z","requestid":"eecba92f-433e-4f3b-8c03-0a68c6557b75","logLevel":"ERROR","logBody":"statusCode: 500 Visibility rule for the user not found.","meta":{"requestIDs":["eecba92f-433e-4f3b-8c03-0a68c6557b75","1a496bb5-0fa9-42e3-9412-78df8125085d"],"jobMetrics":[{"name":"invokeMetric","duration":77,"description":"INVOKE GET forms-v3-0-prod:stable/v3.0/fields/{fieldID} 200"},{"name":"invokeMetric","duration":47,"description":"INVOKE GET forms-v3-0-prod:stable/v3.0/fields/{fieldID}/values/{listItemID} 200"}]},"alias":"stable","env":"prod","userid":"lkalata@tmicoatings.com","service":"Expenses","serviceVersion":"3.0.1378","requestmeta":{"caller":"API Gateway","calledBy":["API Gateway"]}}',
      '{"log":"{"logTime":"2023-02-22T14:46:22.776Z","requestid":"de765625-79f2-4e9e-b060-cad375ee47e3","logLevel":"INFO","logBody":"Starting executing expense policy for expense 344c43b9-bc0c-4a22-be3a-bf1ddd031c2c from org: 8e09252c-88c9-420a-b19c-7b2d696f1297","meta":{},"env":"prod","service":"global-policy-run:scheduled-job-runner-app","serviceVersion":"1.0.11"}\n","stream":"stdout","log_processed":{"logTime":"2023-02-22T14:46:22.776Z","requestid":"de765625-79f2-4e9e-b060-cad375ee47e3","logLevel":"INFO","logBody":"Starting executing expense policy for expense 344c43b9-bc0c-4a22-be3a-bf1ddd031c2c from org: 8e09252c-88c9-420a-b19c-7b2d696f1297","meta":{},"env":"prod","service":"global-policy-run:scheduled-job-runner-app","serviceVersion":"1.0.11"}}',
      '{"logTime":"2023-02-22T14:45:43.368Z","requestid":"eecba92f-433e-4f3b-8c03-0a68c6557b75","logLevel":"ERROR","logBody":5,"meta":{"requestIDs":["eecba92f-433e-4f3b-8c03-0a68c6557b75","1a496bb5-0fa9-42e3-9412-78df8125085d"],"jobMetrics":[{"name":"invokeMetric","duration":77,"description":"INVOKE GET forms-v3-0-prod:stable/v3.0/fields/{fieldID} 200"},{"name":"invokeMetric","duration":47,"description":"INVOKE GET forms-v3-0-prod:stable/v3.0/fields/{fieldID}/values/{listItemID} 200"}]},"alias":"stable","env":"prod","userid":"lkalata@tmicoatings.com","service":"Expenses","serviceVersion":"3.0.1378","requestmeta":{"caller":"API Gateway","calledBy":["API Gateway"]}}',
      "(487ec53c-d459-4d4f-be3e-e13f8ffd9509) Incoming identity: {method.request.header.Authorization=******************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************************** [TRUNCATED]",
      '{"logTime":"2023-02-22T20:19:25.284Z","requestid":"eafbdab1-183f-45da-89a6-724025888d02","logLevel":"ERROR","logBody":"Lambda invoke error","meta":{"message":"Function not found: arn:aws:lambda:us-west-2:563373298995:function:dwolla-v3-0-prod:stable","stack":"ResourceNotFoundException: Function not found: arn:aws:lambda:us-west-2:563373298995:function:dwolla-v3-0-prod:stable\n    at Object.extractError (/var/runtime/node_modules/aws-sdk/lib/protocol/json.js:52:27)\n    at Request.extractError (/var/runtime/node_modules/aws-sdk/lib/protocol/rest_json.js:49:8)\n    at Request.callListeners (/var/runtime/node_modules/aws-sdk/lib/sequential_executor.js:106:20)\n    at Request.emit (/var/runtime/node_modules/aws-sdk/lib/sequential_executor.js:78:10)\n    at Request.emit (/var/runtime/node_modules/aws-sdk/lib/request.js:686:14)\n    at Request.transition (/var/runtime/node_modules/aws-sdk/lib/request.js:22:10)\n    at AcceptorStateMachine.runTo (/var/runtime/node_modules/aws-sdk/lib/state_machine.js:14:12)\n    at /var/runtime/node_modules/aws-sdk/lib/state_machine.js:26:10\n    at Request.<anonymous> (/var/runtime/node_modules/aws-sdk/lib/request.js:38:9)\n    at Request.<anonymous> (/var/runtime/node_modules/aws-sdk/lib/request.js:688:12)\n    at Request.callListeners (/var/runtime/node_modules/aws-sdk/lib/sequential_executor.js:116:18)\n    at Request.emit (/var/runtime/node_modules/aws-sdk/lib/sequential_executor.js:78:10)\n    at Request.emit (/var/runtime/node_modules/aws-sdk/lib/request.js:686:14)\n    at Request.transition (/var/runtime/node_modules/aws-sdk/lib/request.js:22:10)\n    at AcceptorStateMachine.runTo (/var/runtime/node_modules/aws-sdk/lib/state_machine.js:14:12)\n    at /var/runtime/node_modules/aws-sdk/lib/state_machine.js:26:10","code":"ResourceNotFoundException","name":"ResourceNotFoundException","time":"2023-02-22T20:19:25.283Z","requestId":"bbc1b896-0df5-4643-9988-25181faae2cd","statusCode":404,"retryable":false,"requestIDs":["eafbdab1-183f-45da-89a6-724025888d02","28c041b6-1513-46fc-a103-cc5a8d588082"],"jobMetrics":[{"name":"dbReadMetric","duration":6,"description":"DB READ FROM Config by key \'{"name":"expense-to-elastic-config"}\' (1 items returned)"},{"name":"esReadMetric","duration":34,"description":"ES READ FROM expenses_org_12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4"}]},"alias":"stable","env":"prod","userid":"mason.jacobs@getcenter.com","service":"Expenses","serviceVersion":"3.0.1378","requestmeta":{"caller":"API Gateway","calledBy":["API Gateway"]}}',
    ];
    for (let msg of messages) {
      // parse if possible
      try {
        msg = JSON.parse(msg);
      } catch {
        // ignore
      }
      for (const hook of slackFilters.hooks) {
        if (!hook.filters) continue;
        for (const filter of hook.filters) {
          const { key, value, operator } = filter;
          SlackReporter.compareItems(_.get(msg, key), operator, value);
        }
      }
    }
  });
});
