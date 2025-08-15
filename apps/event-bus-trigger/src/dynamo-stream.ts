import * as AWS from "aws-sdk";
import _ from "lodash";

import type { IContext, Lambda } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";
import { MicroService } from "@core/service";

import cuid = require("cuid");

/* record format:
	{
		"eventID": "a828c25b50720d0cd072aa40bb92d3f8",
		"eventName": "MODIFY",
		"eventVersion": "1.1",
		"eventSource": "aws:dynamodb",
		"awsRegion": "us-west-2",
		"dynamodb": {
			"ApproximateCreationDateTime": 1487877900,
			"Keys": {
				"timeStamp": {
					"S": "2017-02-23T19:17:00.198Z"
				},
				"key": {
					"S": "540PcI55NL5jG4HmkmNDHK"
				}
			},
			"NewImage": {
				"timeStamp": {
					"S": "2017-02-23T19:17:00.198Z"
				},
				"loginID": {
					"S": "scoobydoo"
				},
				"data": {
					"M": {
						"emailVerified": {
							"BOOL": false
						},
						"firstName": {
							"S": "scooby"
						},
						"lastName": {
							"S": "doo"
						},
						"emailAddress": {
							"S": "scoobydoo@centerid.com"
						},
						"loginID": {
							"S": "scoobydoo"
						},
						"roles": {
							"L": [
								{
									"S": "spender"
								}
							]
						},
						"ID": {
							"S": "540PcI55NL5jG4HmkmNDHK"
						},
						"orgID": {
							"S": "CenterID"
						}
					}
				},
				"eventType": {
					"S": "UPSERT"
				},
				"key": {
					"S": "540PcI55NL5jG4HmkmNDHK"
				},
				"orgID": {
					"S": "CenterID"
				}
			},
			"SequenceNumber": "336552100000000002852260006",
			"SizeBytes": 391,
			"StreamViewType": "NEW_IMAGE"
		},
		"eventSourceARN": "arn:aws:dynamodb:us-west-2:185531107109:table/Users_event/stream/2017-02-23T19:11:45.592"
	}
*/

export type KeyValueMap<T> = Record<string, T>;
export type DynamoDBStreamEventName = "MODIFY" | "INSERT" | "REMOVE";
export type StreamViewType = "NEW_IMAGE" | "OLD_IMAGE" | "NEW_AND_OLD_IMAGES" | "KEYS_ONLY";

// before marshaling
export type IDynamoDBStreamRecord = {
  ApproximateCreationDateTime: number;
  Keys: {
    key: {
      S: string;
    };
    timeStamp: {
      S: string;
    };
  };
  NewImage: any;
  SequenceNumber: string;
  SizeBytes: number;
  StreamViewType: StreamViewType;
};

export type IDynamoDBRecord = {
  // our region
  awsRegion: string;
  dynamodb: IDynamoDBStreamRecord;
  eventID: string;
  eventName: DynamoDBStreamEventName;
  // "aws:dynamodb",
  eventSource: string;
  // DynamoDB-flavored JSON
  eventSourceARN: string;
  // "1.1",
  eventVersion: string;
};

export type IDynamoDBStreamEvent = {
  Records: IDynamoDBRecord[];
  context: IContext;
};

export abstract class DynamoStreamAPI extends MicroService {
  tableName: string;

  constructor(packageJSON: any, tableName: string) {
    super(packageJSON);

    if (!tableName) {
      throw new Error("tableName required");
    }

    this.tableName = tableName;
  }

  invoke(event: IDynamoDBStreamEvent, context: Lambda.ILambdaContext) {
    const ctx: IContext = this.createCIDContext(context);
    ctx.requestID = cuid(); // synthesize this because we don't have a traditional source
    ctx.logger.set({ requestid: ctx.requestID });

    // we get called with an array of one or more records
    // let's filter out the uninteresting records and group the rest by key

    const mapped = event.Records.reduce((accumulator, record) => {
      // ignore anything that is not a NewImage
      // we're only interested in new images - no other event types should occur (unless people are hand-editing)
      if (!_.isEqual(record.eventName, "INSERT")) {
        ctx.logger.verbose(`Ignoring event: ${record.eventName}`);
        return accumulator;
      }

      // extract the table name
      // @ts-expect-error TS2531
      const [, tableName] = record.eventSourceARN.match("table/([a-zA-Z_]+)/stream");
      if (!_.isEqual(this.tableName, tableName)) {
        ctx.logger.error(
          `Ignoring event from wrong table: ${tableName}. Verify your mapping for table ${record.eventSourceARN}`,
        );
        return accumulator;
      }

      // unmarshal from the DynamoDB JSON-variant
      let newImage: IDBEventItem;
      try {
        newImage = AWS.DynamoDB.Converter.output({
          M: record.dynamodb.NewImage,
        }) as IDBEventItem;
      } catch (ex) {
        ctx.logger.error("error with unmarshal", { error: ex });
        return accumulator;
      }

      // group by key
      // save it
      if (!_.hasIn(accumulator, newImage.key)) {
        accumulator[newImage.key] = [];
      }

      accumulator[newImage.key].push(newImage);

      return accumulator;
    }, {});

    // now the records are grouped by key - dispatch them to the handler
    return this.handleRecords(ctx, mapped);
  }

  // handle records mapped into groups by key
  async handleRecords(ctx: IContext, mapped: KeyValueMap<IDBEventItem[]>) {
    // handle them in groups
    for (const key of _.keys(mapped)) {
      try {
        await this.handleKeyGroup(ctx, key, mapped[key]);
      } catch (err) {
        ctx.logger.error("Error in handleKeyGroup", { error: err, key, data: mapped[key] });
        return err;
      }
    }
  }

  // implement this function to be called
  // with pre-parsed, sorted records grouped by key
  abstract handleKeyGroup(ctx: IContext, key: string, records?: IDBEventItem[]);
}
