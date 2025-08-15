process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = '1';

const fs = require("fs").promises;
const Invoker = require("../invoker");

const CONCURRENCY = 10;
const fileName = "data/webhooks.json";

const readTransactionData = async (filename) => {
  const content = await fs.readFile(`${__dirname}/${filename}`, "utf8");
  return JSON.parse(content);
}

const run = async () => {
  const invoke = new Invoker("transactions", "stable", "prod");
  const transactions = await readTransactionData(fileName);

  while (transactions.length > 0) {
    console.log(`${transactions.length} transactions remains`);
    const batch = transactions.splice(0, CONCURRENCY);
    const promises = [];
    
    for (const transaction of batch) {
      transaction.metadata.isRestored = 1;
      const params = {
        body: transaction,
        query: {}
      };
      const element = transaction.elements[0];
      const { idMatchNumber, approvalCode, transactionTime, postedAmount, type, card } = element;
      const cardToken = card.token;
      promises.push(invoke.send("POST", "/v3.1/card/transaction", params)
        .then(() => {
          console.log(`Published transaction ${cardToken} | ${idMatchNumber} | ${approvalCode} | ${type} | ${transactionTime} | ${postedAmount} (${postedAmount.toString().replace(".", "")}) for customer ${transaction.customer.accountNumber}|${transaction.customer.id}`);
        })
        .catch(err => {
          console.log(`Error publishing transaction ${cardToken} | ${idMatchNumber} | ${approvalCode} | ${type} | ${transactionTime} | ${postedAmount}:`);
          console.error(err);
        })
      );
    }

    await Promise.all(promises);
  }

  console.log(`All transactions restored.`);
}

run().then();
