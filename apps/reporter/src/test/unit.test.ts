import cuid from "cuid";
import _ from "lodash";
import { describe, expect, it } from "vitest";

import { CardProgramType } from "@core/cards-sdk";
import { S3UtilsV2, type IDependencies } from "@core/common";
import { Mocks } from "@core/test-utils";

import { ExportFields } from "../ExportFields";
import {
  JobStatus,
  ScheduledJobType,
  ScheduledJobValidator,
  StatementFormat,
  type BudgetPeriodYear,
  type IStatementJob,
} from "../validators";

const ctx = Mocks.getMockContext({
  service: "reporter-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
  },
});

const { orgID } = ctx.user;

const budgetPeriods: BudgetPeriodYear = {
  year: 2018,
  months: [
    { ID: "2018-M1", startDate: "2018-01-01", endDate: "2018-01-31" },
    { ID: "2018-M2", startDate: "2018-02-01", endDate: "2018-02-28" },
    { ID: "2018-M3", startDate: "2018-03-01", endDate: "2018-03-31" },
    { ID: "2018-M4", startDate: "2018-04-01", endDate: "2018-04-30" },
    { ID: "2018-M5", startDate: "2018-05-01", endDate: "2018-05-31" },
    { ID: "2018-M6", startDate: "2018-06-01", endDate: "2018-06-30" },
    { ID: "2018-M7", startDate: "2018-07-01", endDate: "2018-07-31" },
    { ID: "2018-M8", startDate: "2018-08-01", endDate: "2018-08-31" },
    { ID: "2018-M9", startDate: "2018-09-01", endDate: "2018-09-30" },
    { ID: "2018-M10", startDate: "2018-10-01", endDate: "2018-10-31" },
    { ID: "2018-M11", startDate: "2018-11-01", endDate: "2018-11-30" },
    { ID: "2018-M12", startDate: "2018-12-01", endDate: "2018-12-31" },
  ],
  quarters: [
    { ID: "2018-Q1", startDate: "2018-01-01", endDate: "2018-03-31" },
    { ID: "2018-Q2", startDate: "2018-04-01", endDate: "2018-06-30" },
    { ID: "2018-Q3", startDate: "2018-07-01", endDate: "2018-09-30" },
    { ID: "2018-Q4", startDate: "2018-10-01", endDate: "2018-12-31" },
  ],
};

class MockServiceRequest extends Mocks.ServiceRequest {
  send() {
    switch (this.resourcePath) {
      case "/budgetperiods": {
        const orgId = this.queryParams.orgid;
        const { year } = this.queryParams;

        const orgPeriods = {
          "mock-org": {
            "2018": budgetPeriods,
          },
        };
        const periods = _.get(orgPeriods, `${orgId}.${year}`);
        if (periods) {
          return periods;
        } else {
          throw new Error("not found");
        }
      }
      case "/organizations/{organizationID}": {
        return {
          ID: orgID,
          name: "Mock Org",
          cardPrograms: [
            {
              ID: "E529ECF3-09D7-4648-BFD1-110E16F0031D",
              masterFundingAccountReferenceID: "MOCK_MFA_REF_ID",
              programID: "MOCK_DEBIT",
            },
          ],
        };
      }
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}

const dependencies: IDependencies = {
  // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
  S3: Mocks.S3,
  LambdaServiceRequest: MockServiceRequest,
  s3UtilsV2: new S3UtilsV2(),
};

_.merge(ctx.params, dependencies);

const badJobs = {
  missingID: {
    status: JobStatus.pending,
  },
  missingType: {
    ID: "1",
    status: JobStatus.pending,
  },
  illegalStatus: {
    ID: "1",
    type: "illegal-type",
    status: "late",
  },
  missingTimestamp: {
    ID: "1",
    type: ScheduledJobType.statements,
    status: JobStatus.pending,
  },
  missingOrgID: {
    ID: "1",
    type: ScheduledJobType.statements,
    subType: "fanciful",
    status: JobStatus.pending,
    timeStamp: "2018-01-30T17:17:07.043Z",
  },
  badProgramType: {
    ID: "1",
    type: ScheduledJobType.statements,
    subType: "fanciful",
    cardProgramType: "unicorn",
    status: JobStatus.pending,
    timeStamp: "2018-01-30T17:17:07.043Z",
  },
  badHistory: {
    ID: "1",
    type: ScheduledJobType.statements,
    status: JobStatus.pending,
    timeStamp: "2018-01-30T17:17:07.043Z",
    history: [{ activity: JobStatus.active }],
  },
  badHistory2: {
    ID: "1",
    type: ScheduledJobType.statements,
    status: JobStatus.pending,
    timeStamp: "2018-01-30T17:17:07.043Z",
    history: [{ timeStamp: 5, activity: JobStatus.active }],
  },
  badHistory3: {
    ID: "1",
    type: ScheduledJobType.statements,
    status: JobStatus.pending,
    timeStamp: "2018-01-30T17:17:07.043Z",
    history: [{ timeStamp: "time-date", activity: "fred" }],
  },
};

const legalJobs: Record<string, IStatementJob> = {
  monthlyStatement: {
    ID: "1",
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.csv,
    status: JobStatus.active,
    yearAndMonth: "2018-01",
    timeStamp: "2018-01-30T17:17:07.043Z",
    compositeKey: "", // placeholder
    orgID,
  },
  monthlyStatement2: {
    ID: "2",
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.pdf,
    status: JobStatus.active,
    yearAndMonth: "2018-01",
    timeStamp: "2018-01-30T17:17:07.043Z",
    compositeKey: "", // placeholder
    orgID,
    dependencies: ["1"],
  },
  monthlyStatement3: {
    ID: "2",
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.csv,
    status: JobStatus.active,
    yearAndMonth: "2018-01",
    timeStamp: "2018-01-30T17:17:07.043Z",
    compositeKey: "", // placeholder
    orgID,
    dependencies: ["1"],
  },
  monthlyStatement4: {
    ID: "2",
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.csv,
    status: JobStatus.active,
    timeStamp: "2018-01-30T17:17:07.043Z",
    orgID,
    compositeKey: "", // placeholder
    yearAndMonth: "2018-01",
    dependencies: ["1"],
    history: [{ timeStamp: "2018-01-30T17:17:07.043Z", activity: JobStatus.active }],
  },
  raw: {
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    status: JobStatus.active,
    orgID,
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.pdf,
    compositeKey: "", // placeholder
    yearAndMonth: "2018-01",
    timeStamp: "2018-01-30T17:17:07.043Z",
  },
  pdfStatement: {
    ID: cuid(),
    type: ScheduledJobType.statements,
    subType: "orgMonthly",
    status: JobStatus.active,
    orgID,
    cardProgramType: CardProgramType.debit,
    format: StatementFormat.pdf,
    yearAndMonth: "2018-01",
    timeStamp: "2018-01-30T17:17:07.043Z",
    compositeKey: "", // placeholder
    template: "statement",
  },
};

for (const jobType in legalJobs) {
  const jobInfo = legalJobs[jobType];
  if (!jobInfo) throw new Error("jobInfo is missing");
  jobInfo.compositeKey = `${jobInfo?.status}|${jobInfo?.type}|${jobInfo?.subType}`;
}

describe("validator", function () {
  it("bad jobs", async function () {
    const validator = new ScheduledJobValidator();
    for (const job in badJobs) {
      try {
        await validator.validate(badJobs[job]);
      } catch (err) {
        expect(err).to.exist;
        console.log(`${job} fails verification with: ${err}`);
      }
    }
  });

  it("legal jobs", async function () {
    const validator = new ScheduledJobValidator();
    for (const job in legalJobs) {
      try {
        await validator.validate(legalJobs[job]);
      } catch (err) {
        expect(err).to.not.exist;
      }
    }
  });

  it("Currency Regex", function () {
    const currencyMappings: { s: string; val?: number }[] = [
      { s: "3.14", val: 3.14 },
      { s: "-3.14", val: -3.14 },
      { s: "a23", val: undefined },
    ];
    for (const mapping of currencyMappings) {
      try {
        const match = mapping.s.match(ExportFields.currencyRegex);
        if (mapping.val) {
          expect(match).to.exist;
          expect(match?.length).to.equal(1);
        } else {
          expect(match).to.not.exist;
        }
      } catch (err) {
        expect(err).to.not.exist;
      }
    }
  });
});
