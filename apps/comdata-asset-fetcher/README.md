# Comdata Asset Fetcher

This app connects to CorPay's SFTP server and moves files into an S3 bucket for further processing by workato.

_Note: We're still trying to get clarity about workato._

## Execution in production

This service is kicked off by an eventbridge rule named similarly to `comdataassetfetcher-v3-0-${environment}-fetch-assets`
which submits an event every 10 minutes with the following body: `{ "action": "downloadStatements" }`

## Testing this app

Because this service only interacts with the live CorPay SFTP server, there isn't currently a particularly safe way
to do a true end-to-end test. The test scenario was described as something along the following:

- Notify CorPay that we will be adding files to the SFTP server. _In the past, their intrusion detection software
  flagged this activity as a threat, and they completely disabled the SFTP feed._
- _If testing outside of production: disable the production eventbridge rule so it doesn't pick up the change._
- Download a copy of a recent CorPay file from S3 and re-upload it back to their SFTP server.
- Manually submit the `{ "action": "downloadStatements" }` event (or wait ~10 minutes for the automatic production one).
- Check logs, S3, etc. to ensure everything works as expected.
- _If you turned it off, don't forget to re-enable the eventbridge rule._

### Basic testing

A new action type of `verifyConnectivity` action is now available to allow more basic testing without interfering
with production data. This basically mimics the skipped integration test

- Go to the [AWS Lambda page for `comdata-asset-fetcher``](https://us-west-2.console.aws.amazon.com/lambda/home?region=us-west-2#/functions/comdataassetfetcher-v3-0-stage?tab=aliases)
  and find the alias/version you would like to test.
- Submit a test event with the body of `{ "action": "verifyConnectivity" }`
- The Lambda console will print out the log messages from this test, which should include basic stats about the
  remote root directory, and any files currently available (usually none).
