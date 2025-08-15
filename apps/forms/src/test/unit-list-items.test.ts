import { beforeAll, describe, expect, it } from "vitest";

import { FieldUIType } from "../Types";
import { Fields, setup } from "./setup-unit-tests";

describe("List items tests", { sequential: true }, function () {
  beforeAll(setup);

  describe("POST /v3.0/values/search", { sequential: true }, function () {
    let response = null;
    const testFields = [];
    const data = [
      {
        values: [
          {
            name: "Test 1",
          },
          {
            name: "Test 2",
          },
          {
            name: "Test 3",
          },
        ],
        name: "Test search list items 1",
      },
      {
        values: [
          {
            name: "Test 5",
          },
          {
            name: "Test 6",
          },
        ],
        name: "Test search list items 2",
      },
    ];

    beforeAll(async () => {
      for (const item of data) {
        await Fields.create({ ...item, uiType: FieldUIType.list }, 200);
      }

      // @ts-expect-error TS2345
      const response1 = await Fields.getAll(200, null, "description[asc]");
      expect(response1.body.length).to.not.equal(0);
      data.forEach((dataItem) => {
        const field = response1.body.find((item) => item.name === dataItem.name);

        // @ts-expect-error TS2345
        testFields.push(field);
      });
      expect(testFields.length).to.equal(data.length);
    });

    it("should search list items by property", async () => {
      // @ts-expect-error TS2532
      let response1 = await Fields.searchListItems(200, [{ property: testFields[0].property }]);
      expect(response1.body.length).to.equal(3);

      // @ts-expect-error TS2532
      response1 = await Fields.searchListItems(200, [{ property: testFields[1].property }]);
      expect(response1.body.length).to.equal(2);

      response1 = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[0].property },

        // @ts-expect-error TS2532
        { property: testFields[1].property },
      ]);
      expect(response1.body.length).to.equal(5);
    });

    it("should search list items by property and IDs", async () => {
      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        {
          // @ts-expect-error TS2532
          property: testFields[0].property,

          // @ts-expect-error TS2532
          listItems: [testFields[0].values[0].ID, testFields[0].values[2].ID],
        },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);

      // @ts-expect-error TS2532
      [testFields[0].values[0].ID, testFields[0].values[2].ID].forEach((ID) => {
        // @ts-expect-error TS18047
        const returnedItem = response.body.find((item) => item.ID === ID);
        expect(returnedItem).to.exist;
      });

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[0].property, listItems: [testFields[0].values[1].ID, "test 123"] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(1);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: [testFields[1].values[1].ID] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(1);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: ["test 123"] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(0);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        {
          // @ts-expect-error TS2532
          property: testFields[0].property,

          // @ts-expect-error TS2532
          listItems: [testFields[0].values[0].ID, testFields[0].values[2].ID],
        },

        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: ["test 123"] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[0].property, listItems: [testFields[0].values[1].ID, "test 123"] },

        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: [testFields[1].values[1].ID] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);
    });

    it("should search list items by names", async () => {
      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        {
          // @ts-expect-error TS2532
          property: testFields[0].property,

          // @ts-expect-error TS2532
          listItems: [testFields[0].values[0].name, testFields[0].values[2].name],
        },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[0].property, listItems: [testFields[0].values[1].name, "test 123"] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(1);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [{ property: testFields[1].property }]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: [testFields[1].values[1].name] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(1);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        // @ts-expect-error TS2532
        { property: testFields[1].property, listItems: ["test"] },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(0);

      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        {
          // @ts-expect-error TS2532
          property: testFields[0].property,

          // @ts-expect-error TS2532
          listItems: [testFields[0].values[0].ID, testFields[0].values[1].name],
        },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);
    });

    it("should search list items by names", async () => {
      // @ts-expect-error TS2322
      response = await Fields.searchListItems(200, [
        {
          // @ts-expect-error TS2532
          property: testFields[0].property,

          // @ts-expect-error TS2532
          listItems: [testFields[0].values[0].ID, testFields[0].values[1].name],
        },
      ]);

      // @ts-expect-error TS18047
      expect(response.body.length).to.equal(2);
    });
  });
});
