# Travel utility scripts

These scripts are (currently) only used for parsing offline/sample data given to
us by third parties (e.g. Spotnana). Each script should include a large comment
block that explain its intended purpose and how to use it.

## Data

Data files are available in slack, but also archived in Confluence:

- [Spotnana Data Details and Samples](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/85491939/Spotnana+TMC+Booking+data+structure)

## Tasks

Travel Tasks is an SQS queue that allows us to execute arbitrary tasks. You can trigger these tasks by manually submitting a message to the appropriate queue:

- [stage](https://us-west-2.console.aws.amazon.com/sqs/v2/home?region=us-west-2#/queues/https%3A%2F%2Fsqs.us-west-2.amazonaws.com%2F563373298995%2Fcid-stage-travel-tasks)
- [prod](https://us-west-2.console.aws.amazon.com/sqs/v2/home?region=us-west-2#/queues/https%3A%2F%2Fsqs.us-west-2.amazonaws.com%2F563373298995%2Fcid-prod-travel-tasks)

The message looks something like this, but please verify specific format info against [ITravelTaskSQSMsg](https://github.com/touchstone-id/cloud-libs/blob/develop/cid-sqs/src/types.ts#L69-L77):

```json
{
  "body": {
    "projectBookings": {
      "<ORGID>": ["<BOOKING_ID>", "<BOOKING_ID2>"],
      "<ORGID2>": "ALL"
    },
    "filters": {
      "startDate": "<OPTIONAL DATE>",
      "endDate": "<OPTIONAL DATE>"
    }
  }
}
```
