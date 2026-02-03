import {
  afterAll,
  describe,
  expect,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type Context,
} from "vitest";

import { getCtx, Utils, type IContext } from "@core/common";
import { fake } from "@core/fake-data";

import {
  DefaultTransformer,
  fromMongoUUID,
  MongoErrorCodes,
  NoOrgDefaultTransformer,
  parseSortParams,
  Schema,
  stringifyMongo,
  toMongoUUID,
  type IDatabaseCreate,
  type MongoWrapper,
} from "..";
import { MongoInstance } from "../instance";

const ctx: IContext = getCtx({ orgID: Utils.newID() } as any, undefined, undefined, undefined);

// Add local mongodb config
ctx.queryConfig = <T = unknown>(configName: string): Promise<T> => {
  switch (configName) {
    case "mongodb.json":
      return Promise.resolve({
        privateEndpoint: "mongodb://localhost:27017",
      } as T);

    default:
      throw new Error("No such config in ctx Mock");
  }
};

class DocObject {
  public orders: Order[] = [];

  constructor(
    public ID: string,
    public orgID: string,
    public status: string,
    public other: string,
  ) {}
}

class Order {
  constructor(
    public ID: string,
    public name: string,
  ) {}
}

type LocalTestContext = {
  ctx: IContext;
  wrapper: MongoWrapper<DocObject>;
} & Context;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

const docID = Utils.newID();
const orderID = Utils.newID();

describe("Mongo admin", () => {
  // before(async function () {
  // });

  afterAll(async function () {
    // Close mongodb connection
    await MongoInstance.close();
  });

  it("should list databases", async () => {
    const result = await MongoInstance.listDatabases(ctx);
    expect(result.databases).to.be.an("array");
    const dbNames = result.databases.map((info) => info.name);
    expect(dbNames).to.include("admin");
  });

  it("should confirm database exists", async () => {
    let exists = await MongoInstance.databaseExists(ctx, "admin");
    expect(exists).to.be.true;
    exists = await MongoInstance.databaseExists(ctx, "thisDatabaseDoesNotExist");
    expect(exists).to.be.false;
  });

  it("should confirm database exists", async () => {
    let exists = await MongoInstance.databaseExists(ctx, "admin");
    expect(exists).to.be.true;
    exists = await MongoInstance.databaseExists(ctx, "thisDatabaseDoesNotExist");
    expect(exists).to.be.false;
  });

  it("should create new database", async () => {
    const dbName = "testDB" + fake.string.alphanumeric(10);
    let exists = await MongoInstance.databaseExists(ctx, dbName);
    expect(exists, "database does not exist").to.be.false;
    try {
      const collectionName = "testCollection" + fake.string.alphanumeric(10);
      const viewName = "testView" + fake.string.alphanumeric(10);
      const params: IDatabaseCreate = {
        name: dbName,
        collections: [
          {
            name: collectionName,
            schema: {
              validationLevel: "strict",
              validationAction: "error",
              validator: {
                $jsonSchema: {
                  ...Schema.bson.object,
                  description: `${collectionName} object`,
                  additionalProperties: false,
                  required: ["test"],
                  properties: {
                    _id: Schema.uuid,
                    test: Schema.bson.string,
                    _meta: Schema.entityMeta,
                  },
                },
              },
            },
            indexes: [
              {
                columns: {
                  test: 1,
                },
                options: {
                  name: "ck-name",
                  unique: true,
                },
              },
              {
                columns: {
                  test: "text",
                },
                options: {
                  name: "tx-test",
                },
              },
            ],
            views: [
              {
                name: viewName,
                pipeline: [
                  {
                    $lookup: {
                      from: collectionName,
                      localField: "vtest",
                      foreignField: "test",
                      as: "v",
                    },
                  },
                  {
                    $project: {
                      _id: 0,
                    },
                  },
                ],
              },
            ],
          },
        ],
      };
      const db = await MongoInstance.createDatabase(ctx, params);
      expect(db).to.be.an("object");
      exists = await MongoInstance.databaseExists(ctx, dbName);
      expect(exists, "database exists").to.be.true;
      const instance = new MongoInstance(ctx, dbName);

      const collections = await instance.listCollections(undefined, false);
      expect(collections.length).to.equal(3); // one extra for system.views

      exists = await instance.isCollection(collectionName);
      expect(exists, "collection is a collection").to.be.true;
      exists = await instance.isView(viewName);
      expect(exists, "view is a view").to.be.true;
    } finally {
      const success = await MongoInstance.dropDatabase(ctx, dbName);
      expect(success).to.be.true;
    }
  });

  it("should list collections", async () => {
    const instance = new MongoInstance(ctx, "admin");
    const collections = await instance.listCollections(undefined, false);
    expect(collections).to.be.an("array");
    const collectionNames = collections.map((info) => info.name);
    expect(collectionNames).to.include("system.version");
  });

  it("should confirm collection exists", async () => {
    const instance = new MongoInstance(ctx, "admin");
    let exists = await instance.collectionExists("system.version");
    expect(exists).to.be.true;
    exists = await instance.collectionExists("thisCollectionDoesNotExist");
    expect(exists).to.be.false;
  });
});

describe("Mongo transformer class functionality", () => {
  it("should allow child transformers", () => {
    // TODO
    // class Foo {
    //   constructor(private bar: string) {}
    // }

    class FooTransformer extends DefaultTransformer {
      constructor(thisCtx: IContext) {
        super(thisCtx, "ID");
      }
    }

    const t = new FooTransformer(ctx);
    expect(t, "FooTransformer should exist").to.exist;

    // TODO
  });

  it("should convert UUIDs", () => {
    const strID = Utils.newID();
    const binID = toMongoUUID(strID);
    const strID2 = fromMongoUUID(binID);
    expect(strID).equal(strID2);
  });

  it("DefaultTransformer generates complex primary keys", () => {
    const transformer = new DefaultTransformer<DocObject>(ctx, "ID");
    const mongoID = transformer.getMongoID(docID);
    expect(mongoID).to.be.an("object");
    expect(mongoID).to.have.keys("ID", "orgID");
  });

  it("NoOrgDefaultTransformer generates complex primary keys", () => {
    const transformer = new NoOrgDefaultTransformer<DocObject>(ctx, "ID");
    const mongoID = transformer.getMongoID(docID);
    expect(mongoID).to.be.an("object");
    // These are keys on the Binary type from uuid-mongodb, since vitest type checking doesn't work at runtime.
    expect(mongoID).to.have.keys("buffer", "position", "sub_type", "toString");
  });
});

describe("Converts query param to Mongo sort params", () => {
  it("should convert desc to -1 and ascending to 1", () => {
    const params = "zoop[desc];boop[asc]";
    expect(parseSortParams(params)).to.deep.equal({ zoop: -1, boop: 1 });
  });
  it("should default to ascending if no order was specified", () => {
    const params = "boop;woop";
    expect(parseSortParams(params)).to.deep.equal({ boop: 1, woop: 1 });
  });
  it("should error out if sorting order is not supported", () => {
    const params = "boop[bzzt]";
    expect(() => parseSortParams(params)).to.throw();
  });
  it("should not error with trailing ;", () => {
    const params = "boop;;;";
    expect(parseSortParams(params)).to.deep.equal({ boop: 1 });
  });
  it("should not error with empty string", () => {
    const params = "";
    expect(parseSortParams(params)).to.deep.equal({});
  });
});

// Run this set of tests for both types of transformer, so we know things
// will work with both simple and complex _id values.
describe.each([{ transformer: DefaultTransformer }, { transformer: NoOrgDefaultTransformer }])(
  "Mongo wrapper: $transformer}",
  ({ transformer }) => {
    describe("Mongo wrapper: $transformer}", () => {
      beforeEach(async (context) => {
        // Create mongodb wrapper to manage mongodb operations
        const dbNameTest = `mongodb-test-${Utils.newID()}`;
        const collectionName = `collection-${Utils.newID()}`;
        const primaryKey = "ID";
        // Set up (recreate) the MongoDB database and collection(s)
        const mongoParams: IDatabaseCreate = {
          name: dbNameTest,
          collections: [{ name: collectionName, schema: {} }],
        };
        await MongoInstance.createDatabase(ctx, mongoParams, true);
        const transform = new transformer<DocObject>(ctx, primaryKey);
        const instance = new MongoInstance(ctx, dbNameTest);
        context.wrapper = await instance.getWrapper<DocObject>(collectionName, transform);
        // Clean all documents in case if there was a failed test run before
        // Insert one new document for the tests
        const document = new DocObject(
          docID,
          ctx.user.orgID,
          "active",
          fake.string.alphanumeric(20),
        );
        document.orders = [{ ID: orderID, name: fake.person.fullName() }];
        const doc = await context.wrapper.insert(document);
        expect((doc as any)._meta, "meta should not exist").to.not.exist;
        context.ctx = ctx;
        return async () => {
          await MongoInstance.dropDatabase(ctx, dbNameTest);
        };
      });

      afterAll(async () => {
        // Close mongodb connection
        await MongoInstance.close();
      });

      it("should find document by ID", async ({ wrapper }) => {
        const doc = await wrapper.findByID(docID);
        expect(doc?.ID).equal(docID);
        expect((doc as any)._meta).to.not.exist;
      });

      it("should findArray document by status", async ({ wrapper }) => {
        const docs = await wrapper.findArray({ status: "active" });
        expect(docs.length).equal(1);
        docs.forEach((doc) => {
          expect((doc as any)._meta).to.not.exist;
        });
      });

      it("should findOne document by status", async ({ wrapper }) => {
        const doc = await wrapper.findOne({ status: "active" });
        expect(doc?.status).to.equal("active");
        expect(Array.isArray(doc)).to.equal(false);
        expect((doc as any)._meta).to.not.exist;
      });

      it("should upsert document by ID (default)", async ({ wrapper }) => {
        const doc = (await wrapper.findByID(docID))!;
        expect(doc.status).to.equal("active");

        const newOther = fake.string.alphanumeric(20);
        expect(doc.other, "sanity check on generated fake data").to.not.equal(newOther);
        doc.other = newOther;
        await wrapper.upsert(doc);

        const docs = await wrapper.findArray({});
        expect(docs).to.have.lengthOf(1);
        expect(docs[0]?.ID).equal(doc.ID);
        expect(docs[0]?.other).equal(newOther);
      });

      it("should upsert document by non-default key", async ({ wrapper }) => {
        const doc = (await wrapper.findByID(docID))!;
        expect(doc.status).to.equal("active");

        const newOther = fake.string.alphanumeric(20);
        expect(doc.other, "sanity check on generated fake data").to.not.equal(newOther);
        doc.other = newOther;
        await wrapper.upsert(doc, { filterKeys: ["status"] });

        const docs = await wrapper.findArray({});
        expect(docs).to.have.lengthOf(1);
        expect(docs[0]?.ID).equal(doc?.ID);
        expect(docs[0]?.other).equal(newOther);
      });

      it("should update document by ID", async ({ wrapper }) => {
        await wrapper.updateByID(docID, { $set: { status: "disabled" } });
        const docs = await wrapper.findArray({});
        expect(docs[0]?.status).equal("disabled");
      });

      it("should update document if changeStreamTime is greater or equal lastModifiedTime", async ({
        wrapper,
      }) => {
        const date = new Date();
        const changeStreamTime = date.getTime();
        await wrapper.updateByID(docID, { $set: { status: "enabled" } }, { changeStreamTime });
        const docs = await wrapper.findArray({});
        expect(docs[0]?.status).equal("enabled");
      });

      it("should not update document if changeStreamTime is less than lastModifiedTime", async ({
        wrapper,
      }) => {
        const date = new Date();
        date.setDate(date.getDate() - 1);
        const changeStreamTime = date.getTime();
        await expect(() =>
          wrapper.updateByID(docID, { $set: { status: "disabled" } }, { changeStreamTime }),
        ).rejects.toThrowError(MongoErrorCodes.OutdatedChangeStreamTime);
        const docs = await wrapper.findArray({});
        expect(docs[0]?.status).not.equal("disabled");
      });

      it("should insert to nested array", async ({ wrapper }) => {
        const order = new Order(Utils.newID(), fake.person.fullName());
        await wrapper.insertToNestedArray(docID, "orders", order);
        const docs = await wrapper.findArray({});
        expect(docs[0]?.orders.length).equal(2, "should contain original plus new order");
      });

      it("should manipulate item in nested array", async ({ wrapper }) => {
        await wrapper.updateItemInNestedArray({
          id: docID,
          arrayName: "orders",
          filter: { ID: orderID },
          item: { name: "Updated order name" },
        });
        const docs = await wrapper.findArray({});
        expect(docs[0]?.orders.length).equal(1);
        expect(docs[0]?.orders[0]?.name).equal("Updated order name");
      });

      it("should delete from nested array", async ({ wrapper }) => {
        await wrapper.deleteFromNestedArray({
          id: docID,
          arrayName: "orders",
          item: { ID: orderID },
        });
        const docs = await wrapper.findArray({});
        expect(docs[0]?.orders.length).equal(0);
      });

      it("should hard delete document by ID", async ({ wrapper }) => {
        await wrapper.hardDeleteByID(docID);
        const docs = await wrapper.findArray({});
        expect(docs.length).equal(0);
      });

      it("should hard delete document by filter", async ({ wrapper }) => {
        await wrapper.hardDeleteMany({
          status: "active",
        });
        const docs = await wrapper.findArray({});
        expect(docs.length).equal(0);
      });

      it("should (soft) delete document by ID", async ({ wrapper }) => {
        await wrapper.deleteByID(docID, { note: "testing soft delete" });
        let docs = await wrapper.findArray({});
        expect(docs.length, "find with default includeDeleted=false returns no results").equal(0);
        docs = await wrapper.findArray({}, undefined, { includeDeleted: true });
        expect(docs.length, "find with includeDeleted=true returns soft-deleted result").equal(1);
        expect((docs?.[0] as any)._deleted?.dateTime).to.exist;
        expect((docs?.[0] as any)._deleted?.note).to.contain("testing soft delete");
      });

      it("should (soft) delete document by filter", async ({ wrapper }) => {
        await wrapper.deleteMany({ status: "active" }, { note: "testing soft delete" });
        let docs = await wrapper.findArray({});
        expect(docs.length, "find with default includeDeleted=false returns no results").equal(0);
        docs = await wrapper.findArray({}, undefined, { includeDeleted: true });
        expect(docs.length, "find with includeDeleted=true returns soft-deleted result").equal(1);
      });

      it("should un-delete document by ID", async ({ wrapper }) => {
        // Set up the test with a _deleted record
        await wrapper.deleteByID(docID, { note: "testing soft delete" });
        let docs = await wrapper.findArray({}, undefined, { includeDeleted: true });
        expect(docs.length, "find with includeDeleted=true returns soft-deleted result").equal(1);
        expect((docs?.[0] as any)._deleted?.dateTime).to.exist;
        // This is the
        await wrapper.unDeleteByID(docID);
        docs = await wrapper.findArray({}, undefined, { includeDeleted: false });
        expect(docs).toHaveLength(1);
        expect(docs[0]?.ID).to.equal(docID);
        expect((docs?.[0] as any)._deleted).to.not.exist;
      });
    });
  },
);

describe(`Mongo wrapper: ${DefaultTransformer.name}`, () => {
  let collectionName = "test";
  const primaryKey = "ID";
  beforeEach(async (context) => {
    // Create mongodb wrapper to manage mongodb operations
    const dbNameTest = `mongodb-test-${Utils.newID()}`;
    collectionName = `test-${Utils.newID()}`;
    // Set up (recreate) the MongoDB database and collection(s)
    const mongoParams: IDatabaseCreate = {
      name: dbNameTest,
      collections: [{ name: collectionName, schema: {} }],
    };
    await MongoInstance.createDatabase(ctx, mongoParams, true);
    const transform = new DefaultTransformer<DocObject>(ctx, primaryKey);
    const instance = new MongoInstance(ctx, dbNameTest);
    context.wrapper = await instance.getWrapper<DocObject>(collectionName, transform);
    // Clean all documents in case if there was a failed test run before
    // Insert one new document for the tests
    const document = new DocObject(docID, ctx.user.orgID, "active", fake.string.alphanumeric(20));
    document.orders = [{ ID: orderID, name: fake.person.fullName() }];
    const doc = await context.wrapper.insert(document);
    expect((doc as any)._meta, "meta should not exist").to.not.exist;
    context.ctx = ctx;
    return async () => {
      await MongoInstance.dropDatabase(ctx, dbNameTest);
    };
  });

  afterAll(async () => {
    // Close mongodb connection
    await MongoInstance.close();
  });

  it("should isolate by orgID", async () => {
    // Generate some fake orgIDs for the test
    const orgIDs = {
      a: Utils.newID(),
      b: Utils.newID(),
    };
    expect(orgIDs.a, "isolated orgIDs should not match").to.not.equal(orgIDs.b);
    expect(orgIDs.a, "isolated orgID should not match default org").to.not.equal(ctx.user.orgID);

    // And also some unique orderIDs, so we can double check
    const orderIDs = {
      a: Utils.newID(),
      b: Utils.newID(),
    };

    // Use a single ID value for all documents, so we can test isolation.
    const nonUniqueID = Utils.newID();

    // Insert a document for each org. With the default doc, we should then have 3 orgs.
    for (const [org, orgID] of Object.entries(orgIDs)) {
      ctx.user.orgID = orgID;
      const transform = new DefaultTransformer<DocObject>(ctx, primaryKey);
      const instance = new MongoInstance(ctx, "test");
      const wrapper = await instance.getWrapper<DocObject>(collectionName, transform);

      const document = new DocObject(nonUniqueID, orgID, "active", fake.string.alphanumeric(20));
      document.orders = [{ ID: orderIDs[org], name: fake.person.fullName() }];
      await wrapper.insert(document);
    }

    // Now retrieve each org's docs
    for (const [org, orgID] of Object.entries(orgIDs)) {
      ctx.user.orgID = orgID;
      const transform = new DefaultTransformer<DocObject>(ctx, primaryKey);
      const instance = new MongoInstance(ctx, "test");
      const wrapper = await instance.getWrapper<DocObject>(collectionName, transform);

      const docs = await wrapper.findArray({
        "_id.ID": toMongoUUID(nonUniqueID),
      });
      expect(docs, `should find 1 document for org '${org}'`).to.have.lengthOf(1);
      const [doc] = docs;
      expect(doc?.ID, `document ID matches for org '${org}'`).equal(nonUniqueID);
      expect(doc?.orgID, `document orgID matches for org '${org}'`).equal(orgID);
      expect(doc?.orders[0]?.ID, `document orders[0].ID matches for org '${org}'`).equal(
        orderIDs[org],
      );
    }
  });
});

describe("Utility Functions", () => {
  it("should properly format via stringifyMongo", () => {
    const id = Utils.newID();
    const date = fake.date.soon();
    const regex = /^test\?$/i;
    const query = {
      stringID: id,
      uuid: toMongoUUID(id),
      uuid2: toMongoUUID(id), // a second one to make sure we parse multiples
      date,
      regex,
      nested: {
        date2: date,
      },
    };
    const debug = stringifyMongo(query);
    expect(debug).to.equal(
      `{"stringID":"${id}","uuid":UUID("${id}"),"uuid2":UUID("${id}"),"date":ISODate("${date.toISOString()}"),"regex":${regex},"nested":{"date2":ISODate("${date.toISOString()}")}}`,
    );
  });
});
