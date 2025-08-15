const fs = require("fs");
const requests = require("./data/transaction-logs.json");

async function run() {
    const results = requests.map(r => r["@message"].meta.data.body);
    fs.writeFileSync(`${__dirname}/data/webhooks.json`, JSON.stringify(results, null, " "));
}

run().then().catch(e => console.log(e));
