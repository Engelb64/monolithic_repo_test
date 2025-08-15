# Travel-related scripts

## Batch booking expenses creation

The script seeds travel expenses with various booking scenarios for an org specified in input.json:

### Getting Started

1. **Install Dependencies**: Run `pnpm i` to install the necessary dependencies.

2. **Provide Input**: Populate the `input.json` file with the required information including:

- `orgID` - ID of the org where expenses should be created.
- `bookingTypes` - booking types you'd like to create.
- `isOOPincluded` - if true, it will include OOP managed booking scenarios.
- `isExternalBookingsIncluded` - if true, triggers booking outside of the TMC.
- `isManagedBookingsIncluded` - if true, creates managed booking scenarios. Note that hotel does not have perfect scenario.
- `managedBookingScenarios` - list of managed scenarios that will be triggered if `includeManagedBookings` is true.
- `externalBookingScenarios` list of external scenarios that will be triggered if `includeExternalBookings` is true.
  More details on scenarios can be found [here](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/415793185/Creating+Booking+Matching+Data)

3. **Build the Script**: Run `pnpm run build` to compile the script.

4. **Run the Script**: Execute `pnpm run seed-data` to initiate the script.

5. **Results**: Script outputs its results at seeded-data.txt. Purpose for each generated expense will contain description of scenario.

#### Limitations

- Note, this script doesn't create OOP expenses. Users must manually add them. Synthetic expense details can be seen in `seeded-data.txt`
- Script might timeout when it hasn't been run for a long time because of the cold start; lambda needs to thaw

#### Future improvements

- trigger misc, unknown, and none booking types

## Batch update bookings

This script processes a collection of `PATCH` commands stored in `input.json` to update many bookings (e.g. to change the type). See the
included `sample-input.json` that sets a booking type for `stage`.

To use this sample, rename the file to `input.json` and run the following command:

`TSID_ENVIRONMENT=stage AWS_SDK_LOAD_CONFIG=1 pnpm run batch-update-bookings`

When you are ready to run this against production, you will need to create your own `input.json` and update the command to use
`TSID_ENVIRONMENT=prod`.

### Sample query for input.json

The following aggregation can be used from MongoDB Compass to generate an appropriate `input.json` for this script. Just adjust
the `$match` to fit your criteria and then export as a json file.

```javascript
// Aggregation for the BookingSource collection:
[
  {
    $match: {
      "_id.orgID": UUID("orgID-UUID-goes-here"),
      sourceName: "level2",
      createdDateTime: { $gte: new Date("2024-05-01") },
      "level2.level2Data.airfare.ticketNumber": { $ne: null },
      type: { $ne: "airfare" },
      amount: { $gt: 0 },
      _deleted: null,
    },
  },
  {
    $lookup: {
      from: "Booking",
      localField: "_id",
      foreignField: "sourceIDs.sourceID",
      as: "booking",
    },
  },
  {
    $replaceRoot: {
      newRoot: {
        orgID: {
          // So helpful: https://stackoverflow.com/questions/76804105/mongodb-convert-uuid-to-string-in-projection
          $function: {
            body: "function(x) {return x.toString().slice(6,-2)}",
            args: ["$_id.orgID"],
            lang: "js",
          },
        },
        bookingID: {
          $function: {
            body: "function(x) {return x.toString().slice(6,-2)}",
            args: [{ $first: "$booking._id.ID" }],
            lang: "js",
          },
        },
        patch: [
          {
            op: "replace",
            path: "/type",
            value: "airfare",
          },
        ],
      },
    },
  },
];
```

## Update Airports

Download the latest airport data and save it to the correct location.
Don't forget to commit changes!

`pnpm run update-airports`

You can find links to the latest airport data at https://ourairports.com/data/

## Booking Metrics

This will generate the BookingMetrics report and store it locally as an Excel spreadsheet.

Connect to the AWS VPN (so you can access prod mongodb) and run:

`pnpm run booking-metrics`
