import { promisify } from "util";
import _ from "lodash";

import { Time, type FeatureToggles, type IContext } from "@core/common";
import { Mocks } from "@core/test-utils";

import { entityType, eventTypes } from "../consts";
import { projectFlagEvent } from "../EventStore";
import OpenAPI from "../swagger.json";

export async function setS3Toggles(toggles: FeatureToggles[], ctx: IContext) {
  const s3 = new Mocks.S3({ region: "us-west-2" });
  const putJSONFile = promisify(s3.putJSONFile.bind(s3)) as any;
  await putJSONFile(
    {
      Bucket: ctx.config?.buckets?.config,
      Key: "feature-toggles.json",
    },
    toggles,
  );
}

export function getFlagMockEvents(flagMockData, ctx) {
  const events: any[] = [];
  let i = 0;
  const orgID = "42X";
  while (i < flagMockData.length) {
    const flag = flagMockData[i];
    flag.ID = flagMockData[i].ID || String(i);
    const event = {
      data: flag,
      entityType,
      eventType: flag.isDeleted ? eventTypes.DELETE : eventTypes.UPSERT,
      key: orgID,
      timeStamp: Time.now(),
    };
    events.push(event);
    i++;
  }
  return { [`EventStore_${ctx.env}`]: events };
}

export function getMockCtx(): IContext {
  return Mocks.getMockContext({
    service: "flags-tests",
    useLogger: false,
    params: {
      // LambdaServiceRequest: Mocks.ServiceRequest,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      eventStoreClient: new Mocks.MockEventStoreV1(entityType, "ID", "Flags", projectFlagEvent),
      OpenAPI,
      IsUnitTest: true,
    },
  });
}
