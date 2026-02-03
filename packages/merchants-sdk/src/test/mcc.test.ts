import { describe, expect, it } from "vitest";

import { allMCCs, buildMCCMap, MCCGroups, type ValidMCC } from "../mcc";

describe("MCC and MCC Groups", () => {
  describe("MCCs", () => {
    /**
     * This ensures there are no typos or copy/paste errors in the allMCCs record.
     */
    it("allMCCs data is valid", () => {
      // let lastKey = "";
      for (const [key, value] of Object.entries(allMCCs)) {
        expect(key, "mcc must be exactly 4 digits").toMatch(/^\d{4}$/);
        expect(key, "allMCCs key should match the id in the record it contains").toBe(value.ID);
        // FIXME: Until we fix the "missing" MCCs, they are intentionally out of order in the code.
        // if (lastKey) {
        // expect(Number.parseInt(key), "allMCCs keys should be sorted").toBeGreaterThan(
        //     Number.parseInt(lastKey),
        //   );
        // }
        // lastKey = key;
      }
    });
  });
  describe("MCCGroups", () => {
    /**
     * This ensures there are no typos or copy/paste errors in the MCCGroups record.
     */
    it("MCCGroups includes all MCCs with no duplicates", () => {
      const leftoverMCCs = new Set<ValidMCC>(Object.keys(allMCCs) as ValidMCC[]);
      const groupMCCs = new Set<string>();
      for (const group of Object.values(MCCGroups)) {
        for (const mcc of Object.keys(group.mccs) as ValidMCC[]) {
          expect(
            groupMCCs.has(mcc),
            `should only find one instance of mcc ${mcc} in MCCGroups`,
          ).toBe(false);
          groupMCCs.add(mcc);
          leftoverMCCs.delete(mcc);
        }
      }
      // Corpay says they restrict MCCs not included their MCC Groups list, but there are
      // still a handful that show up in the Mastercard list. Any MCCs appearing in this
      // list should be manually commented out in MCC.ts, or very rarely, added to MCCGroup.ts
      expect(buildMCCMap([...leftoverMCCs]), "Extra MCCs not included in MCCGroups").to.deep.equal(
        {},
      );
    });
  });
});
