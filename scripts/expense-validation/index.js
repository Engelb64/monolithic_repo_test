process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = '1'; // i know

const searchExpenses = require('./src/search');
const deleteExpenses = require('./src/delete');
const restoreExpenses = require('./src/restore');
const options = require('./options.json');

const action = process.argv[2];

switch (action) {
  case 's':
  case 'search':
    return searchExpenses(options.search);
  case 'r':
  case 'restore':
    return restoreExpenses(options.restore);
  case 'd':
  case 'delete':
    return deleteExpenses(options.remove);
  default:
    console.log('Usage:');
    console.log('`node index.js search` to search expenses by idMatchNumber');
    console.log('`node index.js restore` to restore missing expenses');
    console.log('`node index.js delete` to delete duplicate expenses');
    console.log('Do not forget to update options.json before running these');
}