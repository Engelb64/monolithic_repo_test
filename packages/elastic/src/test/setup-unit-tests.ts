import { getCtx } from "@core/common";

import { ElasticClient } from "../ElasticClient";

const ctx = getCtx();

// @ts-expect-error TS2345
export const client = new ElasticClient(null, ctx);

// elasticConfig is private (and would otherwise require mocking S3) so
// override the type to get around this.
(client as any).elasticConfig = {
  elasticClusterUri: "http://localhost:9200",
  excludeFields: [],
  rejectUnauthorized: false,
};

export async function setup(): Promise<void> {
  // To be filled in later (if necessary)
}
