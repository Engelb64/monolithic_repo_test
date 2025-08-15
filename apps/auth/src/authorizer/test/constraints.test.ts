import { describe, expect, it } from "vitest";

import { Permissions, type Role } from "@core/center-sdk";

const list = {
  admin: {
    roleID: "custom-admin",
    permissions: ["cards.admin"],
  },
  readAll: {
    roleID: "custom-readAll",
    permissions: ["cards.read"],
  },
  readSome: {
    roleID: "custom-readSome",
    permissions: ["cards.read"],
    constraints: {
      cards: {
        action: "read",
        list: [
          {
            ID: "id1r",
            name: "name1r",
          },
        ],
        type: "CC",
      },
    },
  },
  readSomeMore: {
    roleID: "custom-readSomeMore",
    permissions: ["cards.read"],
    constraints: {
      cards: {
        action: "read",
        list: [
          {
            ID: "id2r",
            name: "name2r",
          },
        ],
        type: "CC",
      },
    },
  },
  actionIssueSome: {
    roleID: "custom-actionIssue",
    permissions: ["cards.read", "cards.action.issue"],
    constraints: {
      cards: {
        action: "action",
        list: [
          {
            ID: "id1ai",
            name: "name1ai",
          },
        ],
        type: "CC",
      },
    },
  },
  actionLockAll: {
    roleID: "custom-actionLock",
    permissions: ["cards.read", "cards.action.lock"],
  },
  multiActionSome: {
    roleID: "custom-multiAction",
    permissions: ["cards.read", "cards.action.issue", "cards.action.lock"],
    constraints: {
      cards: {
        action: "action",
        list: [
          {
            ID: "id1ma",
            name: "name1ma",
          },
        ],
        type: "CC",
      },
    },
  },
  writeAll: {
    roleID: "custom-writeAll",
    permissions: ["cards.read", "cards.edit"],
  },
  writeSome: {
    roleID: "custom-writeSome",
    permissions: ["cards.read", "cards.edit"],
    constraints: {
      cards: {
        action: "edit",
        list: [
          {
            ID: "id1w",
            name: "name1w",
          },
        ],
        type: "CC",
      },
    },
  },
  writeSomeMore: {
    roleID: "custom-readSomeMore",
    permissions: ["cards.read", "cards.edit"],
    constraints: {
      cards: {
        action: "edit",
        list: [
          {
            ID: "id2w",
            name: "name2w",
          },
        ],
        type: "CC",
      },
    },
  },
};

describe("Constraints", () => {
  describe("should correctly parse role constraints into user constraints", function () {
    // read only
    it("read all", function () {
      const roles = [list.readAll] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });
    it("read some", function () {
      const roles = [list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.deep.equal(["id1r"]);
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });
    it("read all + read some", function () {
      const roles = [list.readAll, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });
    it("read some + read some", function () {
      const roles = [list.readSome, list.readSomeMore] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.deep.equal(["id1r", "id2r"]);
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });

    // read-write
    it("write all", function () {
      const roles = [list.writeAll] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("write all + write some", function () {
      const roles = [list.writeAll, list.writeSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("write all + read some", function () {
      const roles = [list.writeAll, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("write some + write some", function () {
      const roles = [list.writeSome, list.writeSomeMore] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal(undefined);
      expect(userConstraints!.cards!.write).to.deep.equal(["id1w", "id2w"]);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });
    it("write some + read some", function () {
      const roles = [list.writeSome, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.deep.equal(["id1r"]);
      expect(userConstraints!.cards!.write).to.deep.equal(["id1w"]);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });
    it("write some + read all", function () {
      const roles = [list.writeSome, list.readAll] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.deep.equal(["id1w"]);
      expect(userConstraints!.cards!.action).to.equal(undefined);
    });

    // actions
    it("action some + read all", function () {
      const roles = [list.actionIssueSome, list.readAll] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([{ types: ["issue"], list: ["id1ai"] }]);
    });
    it("action some + read some", function () {
      const roles = [list.actionIssueSome, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.deep.equal(["id1r"]);
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([{ types: ["issue"], list: ["id1ai"] }]);
    });
    it("action all + read some", function () {
      const roles = [list.actionLockAll, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([
        { types: ["lock"], list: "unconstrained" },
      ]);
    });
    it("action all + another action some", function () {
      const roles = [list.actionLockAll, list.actionIssueSome, list.readSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([
        { types: ["lock"], list: "unconstrained" },
        { types: ["issue"], list: ["id1ai"] },
      ]);
    });
    it("action some + read some + write some", function () {
      const roles = [list.readSome, list.writeSome, list.actionIssueSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.deep.equal(["id1r"]);
      expect(userConstraints!.cards!.write).to.deep.equal(["id1w"]);
      expect(userConstraints!.cards!.action).to.deep.equal([{ types: ["issue"], list: ["id1ai"] }]);
    });
    it("multi action some + action some", function () {
      const roles = [list.multiActionSome, list.actionIssueSome] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal(undefined);
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([
        { types: ["issue", "lock"], list: ["id1ma"] },
        { types: ["issue"], list: ["id1ai"] },
      ]);
    });
    it("multi action some + action some + action all", function () {
      const roles = [
        list.multiActionSome,
        list.actionIssueSome,
        list.actionLockAll,
      ] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);

      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal(undefined);
      expect(userConstraints!.cards!.action).to.deep.equal([
        { types: ["issue", "lock"], list: ["id1ma"] },
        { types: ["issue"], list: ["id1ai"] },
        { types: ["lock"], list: "unconstrained" },
      ]);
    });

    // admin
    it("admin + read some", function () {
      const roles = [list.readSome, list.admin] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("admin + write some", function () {
      const roles = [list.writeSome, list.admin] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("admin + read some + write some", function () {
      const roles = [list.readSome, list.writeSome, list.admin] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
    it("admin + read some + action some", function () {
      const roles = [list.readSome, list.actionIssueSome, list.admin] as unknown as Role[];
      const userConstraints = Permissions.getUserConstraints(roles);
      expect(userConstraints!.cards!.read).to.equal("unconstrained");
      expect(userConstraints!.cards!.write).to.equal("unconstrained");
      expect(userConstraints!.cards!.action).to.equal("unconstrained");
    });
  });
});
