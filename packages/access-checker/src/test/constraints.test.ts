import { describe, expect, it } from "vitest";

import { AccessConstraints as Constraints, Permissions, RoleCode, UNCONSTRAINED } from "..";

const constraints = {
  none: { cards: { read: UNCONSTRAINED, write: UNCONSTRAINED, action: UNCONSTRAINED } },
  undef: { cards: {} },
  read: { cards: { read: ["rc1", "rc2"] } },
  readWrite: { cards: { read: ["rc1", "rc2"], write: ["wc1", "wc2"] } },
  write: { cards: { read: UNCONSTRAINED, write: ["wc1", "wc2"] } },
  oneAction: { cards: { action: [{ types: ["issue"], list: ["ac1", "ac2"] }] } },
  multiAction: {
    cards: {
      action: [
        { types: ["issue", "lock"], list: ["ac1", "ac2"] },
        { types: ["lock"], list: ["ac2", "ac3"] },
      ],
    },
  },
  actionRead: {
    cards: { action: [{ types: ["issue"], list: ["ac1", "ac2"] }], read: ["rc1", "rc2"] },
  },
  actionWrite: {
    cards: { action: [{ types: ["issue"], list: ["ac1", "ac2"] }], write: ["wc1", "wc2"] },
  },
  uActionWrite: {
    cards: { action: [{ types: ["issue"], list: UNCONSTRAINED }], write: ["wc1", "wc2"] },
  },
  uWriteAction: {
    cards: { action: [{ types: ["issue"], list: ["ac1", "ac2"] }], write: UNCONSTRAINED },
  },
};

describe("Constraints", () => {
  describe("should correctly parse constraints for read operation", function () {
    it("no constraints", function () {
      const userConstraints = constraints.none;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter).to.equal(null);
    });
    it("undefined constraints", function () {
      const userConstraints = constraints.undef;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter).to.equal(null);
    });
    it("read constraints", function () {
      const userConstraints = constraints.read;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["rc1", "rc2"]);
    });
    it("read and write constraints", function () {
      const userConstraints = constraints.readWrite;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["rc1", "rc2", "wc1", "wc2"]);
    });
    it("read and action constraints", function () {
      const userConstraints = constraints.actionRead;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["rc1", "rc2", "ac1", "ac2"]);
    });
    it("unconstrained read and costrainted write", function () {
      const userConstraints = constraints.write;
      const filter = Constraints.getConstraints(userConstraints, "Cards");
      expect(filter).to.equal(null);
    });
  });
  describe("should correctly parse constraints for write operation", function () {
    it("no constraints", function () {
      const userConstraints = constraints.none;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "write");
      expect(filter).to.equal(null);
    });
    it("undefined constraints", function () {
      const userConstraints = constraints.undef;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "write");
      expect(filter).to.equal(null);
    });
    it("read and write constraints", function () {
      const userConstraints = constraints.readWrite;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "write");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["wc1", "wc2"]);
    });
    it("unconstrained read and costrainted write", function () {
      const userConstraints = constraints.write;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "write");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["wc1", "wc2"]);
    });
  });
  describe("should correctly parse constraints for action type operation", function () {
    it("no constraints", function () {
      const userConstraints = constraints.none;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.lock");
      expect(filter).to.equal(null);
    });
    it("undefined constraints", function () {
      const userConstraints = constraints.undef;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.lock");
      expect(filter).to.equal(null);
    });
    it("single action constraint", function () {
      const userConstraints = constraints.oneAction;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.issue");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["ac1", "ac2"]);
    });
    it("multi action constraint one", function () {
      const userConstraints = constraints.multiAction;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.issue");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["ac1", "ac2"]);
    });
    it("multi action constraint two", function () {
      const userConstraints = constraints.multiAction;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.lock");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["ac1", "ac2", "ac3"]);
    });
    it("action + write one", function () {
      const userConstraints = constraints.actionWrite;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.issue");
      expect(filter?.field).to.equal("defaultCostCenterID");
      expect(filter?.list).to.deep.equal(["ac1", "ac2"]);
    });
    it("action + write two", function () {
      const userConstraints = constraints.actionWrite;
      const filter = Constraints.getConstraints(userConstraints, "Cards", "action.lock");
      expect(filter).to.equal(null);
    });
  });

  describe("should correctly return permissions for entity given user constraints", () => {
    it("should allow only read when unconstrained", () => {
      const permissions = Constraints.getEntityPermissions(
        { constraints: constraints.none, permissions: [Permissions.cards.read] },
        {
          permissionGroup: "cards",
          constrainableByIDs: new Set(["rc1"]),
        },
      );

      const permissionsArray = [...permissions];

      expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
    });

    it("should allow all permissions when FM", () => {
      const permissions = Constraints.getEntityPermissions(
        { roles: [RoleCode.FM] },
        {
          permissionGroup: "cards",
          constrainableByIDs: new Set(["rc1"]),
        },
      );

      const permissionsArray = [...permissions];

      expect(permissionsArray).to.deep.equal([
        Permissions.cards.read,
        Permissions.cards.edit,
        Permissions.cards.action.close,
        Permissions.cards.action.issue,
        Permissions.cards.action.limits,
        Permissions.cards.action.lock,
        Permissions.cards.action.replace,
        Permissions.cards.admin,
      ]);
    });

    it("should allow all permissions when unconstrained and admin", () => {
      const permissions = Constraints.getEntityPermissions(
        { constraints: constraints.none, permissions: [Permissions.cards.admin] },
        {
          permissionGroup: "cards",
          constrainableByIDs: new Set(["rc1"]),
        },
      );

      const permissionsArray = [...permissions];

      expect(permissionsArray).to.deep.equal([
        Permissions.cards.read,
        Permissions.cards.edit,
        Permissions.cards.action.close,
        Permissions.cards.action.issue,
        Permissions.cards.action.limits,
        Permissions.cards.action.lock,
        Permissions.cards.action.replace,
        Permissions.cards.admin,
      ]);
    });

    it("undefined constraint", () => {
      const permissions = Constraints.getEntityPermissions(
        { constraints: constraints.undef, permissions: [Permissions.cards.admin] },
        {
          permissionGroup: "cards",
          constrainableByIDs: new Set(["rc1"]),
        },
      );

      const permissionsArray = [...permissions];

      expect(permissionsArray).to.deep.equal([
        Permissions.cards.read,
        Permissions.cards.edit,
        Permissions.cards.action.close,
        Permissions.cards.action.issue,
        Permissions.cards.action.limits,
        Permissions.cards.action.lock,
        Permissions.cards.action.replace,
        Permissions.cards.admin,
      ]);
    });

    describe("'read' constraint", () => {
      it("'rc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          { constraints: constraints.read, permissions: [Permissions.cards.read] },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["rc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });

      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          { constraints: constraints.read, permissions: [Permissions.cards.read] },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });
    });

    describe("'readWrite' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.readWrite,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });

      it("'rc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.readWrite,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["rc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });

      it("'rc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.readWrite,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["rc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });

      it("'wc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.readWrite,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });

      it("'wc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.readWrite,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });
    });

    describe("'write' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.write,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });

      it("'wc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.write,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });

      it("'wc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.write,
            permissions: [Permissions.cards.read, Permissions.cards.edit],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });
    });

    describe("'oneAction' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.oneAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });

      it("'ac1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.oneAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'ac2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.oneAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });
    });

    describe("'multiAction' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.multiAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
              Permissions.cards.action.lock,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });

      it("'ac1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.multiAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
              Permissions.cards.action.lock,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
          Permissions.cards.action.lock,
        ]);
      });

      it("'ac2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.multiAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
              Permissions.cards.action.lock,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
          Permissions.cards.action.lock,
        ]);
      });

      it("'ac3' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.multiAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
              Permissions.cards.action.lock,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac3"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.lock,
        ]);
      });
    });

    describe("'actionRead' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionRead,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });

      it("'ac1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionRead,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'ac2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionRead,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'rc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionRead,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["rc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });

      it("'rc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionRead,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["rc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read]);
      });
    });

    describe("'actionWrite' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([]);
      });

      it("'ac1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'ac2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'wc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });

      it("'wc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.actionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });
    });

    describe("'uActionWrite' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uActionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'wc1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uActionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'wc2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uActionWrite,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["wc2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });
    });

    describe("'uWriteAction' constraint", () => {
      it("'unexpected' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uWriteAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["unexpected"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([Permissions.cards.read, Permissions.cards.edit]);
      });

      it("'ac1' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uWriteAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac1"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });

      it("'ac2' cost center", () => {
        const permissions = Constraints.getEntityPermissions(
          {
            constraints: constraints.uWriteAction,
            permissions: [
              Permissions.cards.read,
              Permissions.cards.edit,
              Permissions.cards.action.issue,
            ],
          },
          {
            permissionGroup: "cards",
            constrainableByIDs: new Set(["ac2"]),
          },
        );

        const permissionsArray = [...permissions];

        expect(permissionsArray).to.deep.equal([
          Permissions.cards.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
        ]);
      });
    });
  });
});
