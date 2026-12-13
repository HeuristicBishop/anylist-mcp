import { describe, it } from "node:test";
import assert from "node:assert/strict";
import AnyListClient from "../src/anylist-client.js";

// AnyListClient with the network sign-in replaced by a fake account.
function makeClient(listNames, defaultListName = null) {
  const client = new AnyListClient({ username: "u", password: "p", defaultListName });
  let logins = 0;
  client._authenticate = async () => {
    logins++;
    client.client = {
      lists: listNames.map(name => ({ name, items: [], stores: [] })),
      getListByName: (n) => client.client.lists.find(l => l.name === n),
    };
  };
  return { client, logins: () => logins };
}

describe("AnyListClient.connect without a default list", () => {
  it("signs in and leaves no list selected when there are several", async () => {
    const { client, logins } = makeClient(["Groceries", "Costco"]);
    assert.equal(await client.connect(null), true);
    assert.equal(logins(), 1);
    assert.equal(client.targetList, null);
    assert.deepEqual(client.getLists().map(l => l.name), ["Groceries", "Costco"]);
  });

  it("selects the only list when there is one", async () => {
    const { client } = makeClient(["Groceries"]);
    await client.connect(null);
    assert.equal(client.targetList.name, "Groceries");
  });

  it("names the available lists when a list action has no list", async () => {
    const { client } = makeClient(["Groceries", "Costco"]);
    await client.connect(null);
    assert.throws(() => client.getStores(), /Specify list_name\. Available lists: Groceries, Costco/);
  });

  it("still uses the default list when one is configured", async () => {
    const { client } = makeClient(["Groceries", "Costco"], "Costco");
    await client.connect(null);
    assert.equal(client.targetList.name, "Costco");
  });

  it("keeps an already selected list", async () => {
    const { client, logins } = makeClient(["Groceries", "Costco"]);
    await client.connect("Costco");
    await client.connect(null);
    assert.equal(client.targetList.name, "Costco");
    assert.equal(logins(), 1);
  });
});
