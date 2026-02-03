import { beforeAll, describe, expect, it } from "vitest";

import { client, setup } from "./setup-unit-tests";

describe("Index Aliases", () => {
  beforeAll(setup);

  it("should update item in an index", async () => {
    const indexName = "test_index_10";
    const schema = {
      mappings: {
        properties: {
          id: { type: "keyword" },
          data: { type: "keyword" },
        },
      },
    };
    const testItems = [
      { ID: "1", name: "Item 1" },
      { ID: "2", name: "Item 2" },
    ];
    await client.CreateIndex(indexName, schema);
    await client.EnsureIndexExists(indexName, schema);
    // @ts-expect-error TS2345
    await client.SaveItem(indexName, testItems[0]);
    // @ts-expect-error TS2345
    await client.SaveItem(indexName, testItems[1]);
    const query = {
      index: indexName,
      body: {
        query: {
          match_all: {},
        },
      },
    };
    const results = await client.Search(query);
    const hits = results.body.hits.hits.map((item) => item._source);
    expect(results.statusCode).to.equal(200);
    expect(hits).to.deep.equal(testItems);
    const body = {
      script: {
        lang: "painless",
        source: "ctx._source.name = params.newValue",
        params: {
          newValue: "Item 3",
        },
      },
    };
    const response = await client.UpdateItemsByQuery(indexName, body);
    expect(response.statusCode).to.equal(200);
    const results2 = await client.Search(query);
    const hits2 = results2.body.hits.hits.map((item) => item._source);
    const updatedItems = testItems.map((item) => ({
      ID: item.ID,
      name: "Item 3",
    }));
    expect(results2.statusCode).to.equal(200);
    expect(hits2).to.deep.equal(updatedItems);

    // Cleanup
    await client.DeleteIndex(indexName);
  });

  it("should delete item in an index", async () => {
    const indexName = "test_index_10";
    const schema = {
      mappings: {
        properties: {
          id: { type: "keyword" },
          data: { type: "keyword" },
        },
      },
    };
    const testItems = [
      { ID: "1", name: "Item 1" },
      { ID: "2", name: "Item 2" },
      { ID: "3", name: "Item 3" },
    ];
    await client.CreateIndex(indexName, schema);
    await client.EnsureIndexExists(indexName, schema);
    // @ts-expect-error TS2345
    await client.SaveItem(indexName, testItems[0]);
    // @ts-expect-error TS2345
    await client.SaveItem(indexName, testItems[1]);
    // @ts-expect-error TS2345
    await client.SaveItem(indexName, testItems[2]);
    const query = {
      index: indexName,
      body: {
        query: {
          match_all: {},
        },
      },
    };
    const results = await client.Search(query);
    const hits = results.body.hits.hits.map((item) => item._source);
    expect(results.statusCode).to.equal(200);
    expect(hits).to.deep.equal(testItems);
    const body = {
      query: {
        terms: {
          ID: ["2", "1"],
        },
      },
    };
    const body2 = {
      query: {
        terms: {
          ID: ["2", "3"],
        },
      },
    };

    await Promise.all([
      client.DeleteItemsByQuery(indexName, body),
      client.DeleteItemsByQuery(indexName, body2),
    ]);
    const results2 = await client.Search(query);
    const hits2 = results2.body.hits.hits.map((item) => item._source);
    expect(results2.statusCode).to.equal(200);
    expect(hits2.length).to.be.equal(0);

    // Cleanup
    await client.DeleteIndex(indexName);
  });

  it("should generate index boost properly", async () => {
    const aliasName = "test_alias";
    const index1 = `${aliasName}_1`;
    const index2 = `${aliasName}_2`;

    const schema = {
      mappings: {
        properties: {
          id: { type: "keyword" },
          data: { type: "keyword" },
        },
      },
    };

    // Cleanup, in case we have leftover stale data that might confuse the test.
    await client.DeleteIndex(index1);
    await client.DeleteIndex(index2);

    // (Re)create the indexes
    await client.EnsureIndexExists(index1, schema);
    await client.EnsureIndexExists(index2, schema);

    // Set up the alias
    await client.AddIndexAlias(index1, aliasName, false);
    const alias = await client.AddIndexAlias(index2, aliasName, true);
    expect(alias?.read).to.contain(index1);
    expect(alias?.write).to.be.equal(index2);

    // Calculate boost
    const writeBoost = 2;
    const readBoost = 1;
    const boost = await client.GetIndicesBoost(aliasName, readBoost, writeBoost);
    expect(boost).to.deep.contain({ [index2]: writeBoost }, "write-index should have full boost");
    expect(boost).to.deep.contain(
      { [index1]: readBoost },
      "read-index should have diminished boost",
    );

    // Cleanup
    // await client.DeleteIndex(index2);
    // await client.DeleteIndex(index1);
  });

  it("should query and update multiple aliased indexes", async () => {
    const aliasName = "test_alias";
    const index1 = `${aliasName}_1`;
    const index2 = `${aliasName}_2`;

    const schema = {
      mappings: {
        properties: {
          id: { type: "keyword" },
          data: { type: "keyword" },
        },
      },
    };

    // Cleanup, in case we have leftover stale data that might confuse the test.
    await client.DeleteIndex(index1);
    await client.DeleteIndex(index2);

    // (Re)create the indexes
    await client.EnsureIndexExists(index1, schema);
    await client.EnsureIndexExists(index2, schema);

    // Set up the alias
    await client.AddIndexAlias(index1, aliasName, false);
    const alias = await client.AddIndexAlias(index2, aliasName, true);
    expect(alias?.read, `read idx should contain ${index1}`).to.contain(index1);
    expect(alias?.write, `read idx should equal ${index2}`).to.be.equal(index2);

    // Insert records into index1 and index2 (via the alias)
    const testData = "test data"; // FIXME: faker!
    await client.SaveItem(index1, { ID: "1", data: testData });
    await client.SaveItem(aliasName, { ID: "2", data: testData });

    // query and ensure results come back sorted/scored properly
    const query = {
      index: aliasName,
      body: {
        query: {
          match_all: {},
        },
      },
    };
    const results = await client.Search(query);
    const { hits } = results.body.hits;
    expect(hits[0]?._index, `first result should be from ${index2}`).to.be.equal(index2);
    expect(hits[0]?._score).to.be.equal(1);
    expect(hits[1]?._index, `second result should be from ${index1}`).to.be.equal(index1);
    expect(hits[1]?._score).to.be.equal(0.8);

    // Cleanup
    await client.DeleteIndex(index2);
    await client.DeleteIndex(index1);
  });

  it("should swap write indexes", async () => {
    const aliasName = "test_alias";
    const index1 = `${aliasName}_1`;
    const index2 = `${aliasName}_2`;

    const schema = {
      mappings: {
        properties: {
          id: { type: "keyword" },
          data: { type: "keyword" },
        },
      },
    };

    // Cleanup, in case we have leftover stale data that might confuse the test.
    await client.DeleteIndex(index1);
    await client.DeleteIndex(index2);

    // (Re)create the indexes
    await client.EnsureIndexExists(index1, schema);
    await client.EnsureIndexExists(index2, schema);

    // Set up the alias
    await client.AddIndexAlias(index1, aliasName, false);
    let alias = await client.AddIndexAlias(index2, aliasName, true);
    expect(alias?.read, `read idx should contain ${index1}`).to.contain(index1);
    expect(alias?.write, `read idx should equal ${index2}`).to.be.equal(index2);

    // Now make index1 the write index
    alias = await client.AddIndexAlias(index1, aliasName, true);
    expect(alias?.read, `read idx should contain ${index2}`).to.contain(index2);
    expect(alias?.write, `read idx should equal ${index1}`).to.be.equal(index1);

    // Cleanup
    await client.DeleteIndex(index2);
    await client.DeleteIndex(index1);
  });
});
