process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

const fs = require("fs");
const Invoker = require("../invoker");
const data = require("./data/validation-logs.json");

async function getOrgByID(orgID) {
  const invoke = new Invoker("organizations", "stable", "prod");

  invoke.setUser({
    orgID: "*",
    roles: ["CR"],
  });

  const params = { path: { organizationID: orgID } };

  return invoke.send("GET", "/v3.0/{organizationID}/private", params);
}

const orgs = [];
const list = [];
const results = {};

console.log(data.map((log) => log.idMatchNumber));

for (let log of data) {
  const orgID = log.orgID;
  if (orgs.indexOf(orgID) < 0) orgs.push(orgID);
}

async function getOrgs(orgs) {
  while (orgs.length > 0) {
    console.log(orgs.length);
    const id = orgs.pop();
    results[id] = results[id] || [];
    const org = await getOrgByID(id);

    const cardProgram = org.cardPrograms.find((i) => i.comdataID?.customerID?.length > 0);
    list.push(`${id},${cardProgram.ID},${org.name}`);

    for (let cp of org.cardPrograms) {
      if (cp.comdataID) {
        const cpid = cp.comdataID.accountCode + "|" + cp.comdataID.customerID;
        if (results[id].indexOf(cpid) < 0)
          results[id].push(cp.comdataID.accountCode + "|" + cp.comdataID.customerID);
      }
    }
  }

  fs.writeFileSync(`${__dirname}/data/orgs.json`, JSON.stringify(results, null, " "));
  fs.writeFileSync(`${__dirname}/data/affected-orgs.csv`, list.join("\n"));
}

getOrgs(orgs)
  .then()
  .catch((e) => console.log(e));
