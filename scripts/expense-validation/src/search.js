const Invoker = require("./invoker");

async function searchExpenses(options) {
  const invoke = new Invoker("expenses", "stable", "prod");
  const date = options.date;
  const amount = options.amount;

  const params = {
    query: {
      orgid: options.orgId,
      transactionid: options.idMatchNumber,
      limit: "3000",
    },
  };

  console.log(`Searching expenses in ${invoke.env} environment.`);
  try {
    const result = await invoke.send("GET", "/v3.0", params);

    if (!result.pagination || !result.items) {
      console.log(result);
    }

    const items = result.items
      ?.filter((i) => !date || i.postedDateTime?.indexOf(date) == 0)
      .filter((i) => !amount || i.amount == amount)
      .map((r) => ({
        id: r.ID,
        amount: r.amount,
        transactionID: r.transactionID,
        postedDateTime: r.postedDateTime,
        status: r.status,
        relatedTransaction: r.relatedTransactions.pop(),
        eventsCount: r.events?.length,
      }));

    console.log(JSON.stringify(items, null, " "));

    console.log(`Number of expenses found: ${result.pagination?.totalItems}`);
    if (items.length !== result.pagination?.totalItems) {
      console.log(`Filtered by date/amount: ${items.length}`);
    }

    return;
  } catch (e) {
    console.log(e);
  }

  return;
}

module.exports = searchExpenses;
