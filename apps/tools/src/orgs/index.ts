import { S3 } from "aws-sdk";

import { fake } from "@core/fake-data";

import { generateFakeUser, generateUsersCsv, type FakeUser, type UsersGenProps } from "./users";

const s3 = new S3({ region: "us-west-2" });
const bucket = "test-orgs-bucket";

export const main = async (props: UsersGenProps) => {
  const { orgID, cardLimit, userRoles } = props;

  const domainName = props.domainName || fake.internet.domainName();

  const fakeUsers: FakeUser[] = [];

  for (let i = 0; i < userRoles.FM.count; i++) {
    const withCard = userRoles.FM.withCard > i;
    fakeUsers.push(
      generateFakeUser({ orgID, domainName, cardLimit, withCard, isFinanceManager: true }),
    );
  }

  for (let i = 0; i < userRoles.SP.count; i++) {
    const withCard = userRoles.SP.withCard > i;
    fakeUsers.push(
      generateFakeUser({ orgID, domainName, cardLimit, withCard, isFinanceManager: false }),
    );
  }

  const csv = generateUsersCsv(fakeUsers);

  try {
    await s3
      .putObject({
        Bucket: bucket,
        Key: `orgdata/${orgID}/Users.csv`,
        ContentType: "text/csv",
        Body: Buffer.from(csv, "binary"),
      })
      .promise();
  } catch (err) {
    console.log(err);
    throw err;
  }
};
