const readline = require('node:readline');
const Invoker = require('./invoker');

const invoke = new Invoker('expenses', 'stable', 'prod');

async function deleteExpenses(dups) {
  console.log(`Removing expense duplicates in ${invoke.env} environment.`);

  if (dups.length === 0) {
    return;
  }

  const isApproved = await getApproval(dups.length);

  if (!isApproved) {
    return;
  }

  while (dups.length > 0) {
    const current = dups.shift();
    if (current.expenseId && current.orgId) {
      console.log(`Removing expense ${current.expenseId} of org ${current.orgId}`);
      await deleteExpense(current.orgId, current.expenseId);
    }
  }

  console.log('All done');
}

const deleteExpense = async (orgid, expenseid) => {
  const params = {
    path: { expenseID: expenseid },
    query: { orgid: orgid }
  };

  await invoke.send('DELETE', '/v3.0/{expenseID}', params).catch((e) => {
    console.log(e);
    return null;
  });

  return null;
};

const getApproval = (dupsCount) => new Promise((resolve) => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.question(`Going to remove ${dupsCount} expenses. Proceed? (y/n):`, answer => {
    answer = answer.toLowerCase();
    const isApproved = answer === 'y' || answer === 'ye' || answer === 'yes';
    rl.close();
    return resolve(isApproved);
  });
});

module.exports = deleteExpenses;
