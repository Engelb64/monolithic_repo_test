const readline = require("node:readline");
const Invoker = require("./invoker");

const invoke = new Invoker("transactions", "stable", "prod");

async function restoreExpenses(options) {
  console.log(`Restoring missing expenses in ${invoke.env} environment.`);
  const transactions = parseTransactions(options);
  if (transactions.length === 0) {
    return;
  }

  const isApproved = await getApproval(transactions.length);

  if (!isApproved) {
    return;
  }

  while (transactions.length > 0) {
    const current = transactions.shift();
    const { customer, elements } = current;
    console.log(
      `Sending transaction ${customer.accountNumber}|${customer.id} ${elements[0].idMatchNumber} for ${elements[0].postedAmount}$`,
    );
    await postTransaction(current);
  }

  console.log("All done");
}

const parseTransactions = (transactions) => {
  return transactions?.map((item) => item["@message"]?.meta?.data?.body || item) || [];
};

const postTransaction = async (transaction) => {
  transaction.metadata.isRestored = 1;
  const params = {
    body: transaction,
    query: {},
  };

  await invoke.send("POST", "/v3.1/card/transaction", params).catch((e) => {
    console.log(e);
    return null;
  });

  return null;
};

const getApproval = (count) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question(`Going to restore ${count} expenses. Proceed? (y/n):`, (answer) => {
      answer = answer.toLowerCase();
      const isApproved = answer === "y" || answer === "ye" || answer === "yes";
      rl.close();
      return resolve(isApproved);
    });
  });

module.exports = restoreExpenses;
