# In case of an oopsie on our side

Sometimes our system can fail to create expenses from received webhooks (like when mongodb is down, for example). In this case we have to restore missing expenses on our own, using data from `transactions` service logs.

## Step 1: getting a list of affected orgs

Go to AWS Console -> CloudWatch Logs Insights and query `/aws/lambda/expense-verifier-v3-0-prod` log group with

```
fields toMillis(@timestamp) as ms, meta.orgID as orgID, meta.idMatchNumber as idMatchNumber, meta.postedDateTime as postedDateTime, meta.amountDue as amountDue, meta.expenseAmount as expenseAmount, meta.approvalCode as approvalCode
| filter logLevel = "ERROR"
| sort ms desc
```

It will show you something something like this
| orgID | idMatchNumber | postedDateTime | amountDue | expenseAmount | approvalCode |
| --- | --- | --- | --- | --- | --- |
| 5fede53b-6d8a-4c13-8004-958ccbaa8aa2 | 04HJ8WXK41 | 2024-12-07 06:32:19 | 22771 | 53101 | 310005 |

---

Export results to json and put that data into `scripts/expense-validation/src/mass-restore-pack/data/validation-logs.json`. If there are more than 10000 records - save results to json, take `ms` value from the last log record in the list and add `and ms < value` ot the filer.
Run `npm run get-orgs`, it will create two files in `data` directory - `orgs.json` and `affected-orgs.csv`. Send `affected-orgs.csv` to the support team so they could work on customer communication and proceed to the next step.

## Step 2: getting webhooks from transactions service logs

Go to AWS Console -> CloudWatch Logs Insights and query `/aws/lambda/transactions-v3-0-prod` log group with

```
fields toMillis(@timestamp) as ms, @message
| filter meta.data.body.elements.0.postedAmount != 0
| sort ms desc
| limit 10000
```

If you have reasonable amount of missing expenses - you can add `and meta.data.body.elements.0.idMatchNumber in [...idMatchNumberList]` to query filter.
If there are more than 10000 records - save results to json, take `ms` value from the last log record in the list and add `and ms < value` to the filter. Continue, until you get all the data in several batches.

Then place all these json files to `scripts/expense-validation/src/mass-restore-pack/data`, rename first one into `transaction-logs.json` and run `npm run extract`. The script will create `data/webhooks.json` that can be used to restore missing expenses. If you have multiple batches - rename it to something like `webhooks-1.json` and proceed to extracting next batch.

## Step 3: restoring expenses

Once you have `data/webhooks.json` prepared, you can run `npm run mass-restore`. Wait till complete and verify a couple of restored expenses manually.

## Step 4: re-uploading ac29

Open `scripts/expense-validation/options.json` and add `"acxDate": "yyyy-mm-dd"` with required date. Usually it's today - the next day after `postedDate` of restored expenses. So if you restoring expenses for `2025-06-12`, your `acxDate` should be `2025-06-13`.
Cleanup `scripts/expense-validation/data/ac29` from any existing ac29 files.
Run `npm run get-acx` to download ac29 files for all affected orgs that we get in Step 1.
Check on `cid-prod-processor-xaction-e427e-8942-4485.fifo` SQS queue and make sure that there are no messages available before re-uplodaing ac29 files.

Upload all these files to `s3://cid-credit-statements/ac29/`.
Make sure files are uploaded one by one with slight delay to avoid expense-verifier service being throttled by AWS when sending events for acx-scraper.Use command below:

```
[Optional] aws sso login

for f in <path-to-core>/scripts/expense-validation/src/mass-restore-pack/data/ac29/* ; do ( sleep 1 ; aws s3 cp $f s3://cid-credit-statements/ac29/) ; done
```

This will re-run expense validation and apply level2 data to all restored expenses.
Check on expense validation again to see if there are more missing expenses of if there are any duplicates.

## Step 5: ~~profit~~ all done

Once expense validation re-run is complete and no new issues found, report back to support and rejoice!
