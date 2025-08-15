export const airfareSQSSample = {
  orgID: "b791a208-9a7a-4b00-8143-7cdc073b78f0",
  Records: [
    {
      messageId: "1",
      receiptHandle: "longId",
      attributes: {
        ApproximateReceiveCount: "1",
        SentTimestamp: "1625702028674",
        SequenceNumber: "18862923793050097408",
        MessageGroupId: "testGROUP",
        SenderId: "AIDAYGK5KKUZ3ELNPDXNE",
        MessageDeduplicationId: "3f0a377ba0a4a460ecb616f6507ce0d8cfa3e704025d4fda3ed0c5ca05468728",
        ApproximateFirstReceiveTimestamp: "1625702028674",
      },
      messageAttributes: {},
      md5OfBody: "c72b9698fa1927e1dd12d3cf26ed84b2",
      eventSource: "aws:sqs",
      eventSourceARN: "arn:aws:sqs:us-west-2:563373298995:cid-dev-level2-data-processor.fifo",
      awsRegion: "us-west-2",
      body: `{
                "controlNumber": 23456,
                "cardToken": "326V77N7L6",
                "last4": "9261",
                "orgID": "b791a208-9a7a-4b00-8143-7cdc073b78f0",
                "idMatchNumber": "UTLHT75MIK",
                "internalTransactionNumber": "F10510773",
                "approvalCode": 123456,
                "transactionDateTime": "2021-02-18 23:59:59",
                "postedDateTime": "2021-02-20 02:51:24",
                "amountDue": 100,
                "type": "Debit",
                "level2Data": {
                    "airfare": [{
                        "passengerName": "MURER/JENNIFER JOHNS",
                        "ticketNumber": "01675959438311",
                        "flightLegs": [{
                            "carrierCode": "UA",
                            "serviceClassCode": "K",
                            "travelDate": "2021-03-30",
                            "departureTime": "08:55:00",
                            "originAirportCode": "ORD",
                            "destinationAirportCode": "MSP",
                            "flightNumber": "3624",
                            "fare": 0,
                            "fee": 0,
                            "fareBasisCode": "KAG2AK",
                            "stopOverCode": "O"
                        }],
                        "issuingCarrier": "016",
                        "issueDate": "2021-02-18",
                        "travelAgencyCode": "45699150",
                        "travelAgencyName": "SPOTNANA TECHNO",
                        "totalFare": 6640,
                        "totalFees": 0,
                        "totalTaxes": 0
                    }]
                },
                "merchant": "UNITED",
                "location": "800-932-2732, TX",
                "env": "dev",
                "userID": "59823d01e583667bcfb51c2a",
                "firstName": "NIK",
                "lastName": "SINGH"
            }`,
    },
  ],
};
