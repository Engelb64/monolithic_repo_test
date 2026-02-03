import { beforeAll, describe, expect, it } from "vitest";

import { client, setup } from "./setup-unit-tests";

describe("Index Templates", () => {
  beforeAll(setup);

  it("should create and delete index templates correctly", async function () {
    const aliasName = "idx_template_test_alias";
    const templateName = "idx_template_test_index";
    const indexName = `${templateName}_test`;

    const schema = {
      index_patterns: [`${templateName}_*`],
      template: {
        aliases: {
          [aliasName]: {},
        },
        mappings: {},
      },
    };

    // Cleanup, in case we have leftover stale data that might prevent
    // auto-assignment of the alias.
    await client.DeleteIndexTemplate(templateName);
    await client.DeleteIndex(indexName);

    // (Re)create the index template and add one index for testing
    await client.EnsureIndexTemplateExists(templateName, schema);
    await client.EnsureIndexExists(indexName, {});

    let alias = await client.GetAlias(aliasName);
    expect(alias?.write).to.be.null;
    expect(alias?.read).to.contain(indexName, "template should auto-add read alias");

    alias = await client.AddIndexAlias(indexName, aliasName, true);
    expect(alias?.write).to.equal(indexName);
    expect(alias?.read, "write alias should not be present in list of read aliases").to.be.empty;

    // Depending on how fast Elastic catches up, the result will either be empty values or null
    alias = await client.DeleteIndexAlias(indexName, aliasName);
    if (alias) {
      expect(alias?.read).to.be.empty;
      expect(alias?.write).to.be.null;
    } else {
      expect(alias).to.be.null;
    }

    // Cleanup
    await client.DeleteIndexTemplate(templateName);
    await client.DeleteIndex(indexName);
  });
});
