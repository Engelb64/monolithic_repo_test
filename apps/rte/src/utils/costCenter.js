import { cloneDeep, forEach, keyBy, uniqBy } from "lodash";

export const createTreeFromList = (costCenters) => {
  if (!costCenters?.length) return [];
  const costCentersMap = keyBy(cloneDeep(costCenters), "ID");
  let root = [];

  forEach(costCentersMap, (curCostCenter) => {
    const { parentID } = curCostCenter;
    if (parentID) {
      if (!costCentersMap[parentID]) return;
      if (!costCentersMap[parentID].children) {
        costCentersMap[parentID].children = [];
      }
      const { children } = costCentersMap[parentID];
      children.push(curCostCenter);
    } else {
      root = [curCostCenter];
    }
  });
  return root;
};

export const removeChildrenOfCostCenter = (costCenters, costCenterID) => {
  const validChoices = [];
  const checkChildren = (cc, depth) => {
    const { ID, children } = cc;
    if (ID === costCenterID) return;
    if (depth >= costCenters.length) return;
    validChoices.push(cc);
    if (!children) return;
    children.forEach((child) => checkChildren(child));
  };
  const tree = createTreeFromList(costCenters);
  // Search from root
  checkChildren(tree[0], 0);

  return validChoices;
};

export const search = (costCentersList, value) => {
  if (!value?.length) return costCentersList;

  const result = [];

  // #Step 1: Create a map of all the cost centers for fast look up
  const costCentersMap = keyBy(costCentersList, "ID");

  // #Step 2: Select only the cost centers that match the search value
  const v = value.toLowerCase();
  const allMatch = costCentersList.filter((cc) => {
    if (cc.name.toLowerCase().includes(v)) {
      result.push(cc);
      return true;
    }
    return false;
  });

  allMatch.forEach((cc) => {
    // Find all parents
    const traverseUp = (node) => {
      if (!node?.parentID || !costCentersMap[node.parentID]) return;
      result.push(costCentersMap[node.parentID]);
      traverseUp(costCentersMap[node.parentID]);
    };
    traverseUp(cc);

    // Find all children
    const traverseDown = (node) => {
      costCentersList.forEach((n) => {
        if (n.parentID === node.ID) {
          result.push(costCentersMap[n.ID]);
          traverseDown(n);
        }
      });
    };

    traverseDown(cc);
  });

  return uniqBy(result, "ID");
};

export const findRelatives = (costCentersList, id) => {
  if (!id) return costCentersList;

  const result = [];

  // #Step 1: Create a map of all the cost centers for fast look up
  const costCentersMap = keyBy(costCentersList, "ID");

  // #Step 2: Select only the cost center with the input id
  const match = costCentersList.find((cc) => cc.ID === id);

  // Find all parents
  const traverseUp = (node) => {
    if (!node.parentID) return;
    result.push(costCentersMap[node.parentID]);
    traverseUp(costCentersMap[node.parentID]);
  };
  traverseUp(match);

  // Find all children
  const traverseDown = (node) => {
    costCentersList.forEach((n) => {
      if (n.parentID === node.ID) {
        result.push(costCentersMap[n.ID]);
        traverseDown(n);
      }
    });
  };
  traverseDown(match);

  return uniqBy(result, "ID");
};

/**
 * Given a list of cost center IDs, return the parent cost centers for those
 * IDs
 * @param costCentersList
 * @param ids
 * @param includeSelf
 * @returns {*}
 */
export const findParents = (costCentersList, ids, includeSelf = false) => {
  const result = [];

  const costCentersMap = keyBy(costCentersList, (c) => c.ID);

  ids.forEach((id) => {
    let cur = costCentersMap[id];
    let parent = null;
    while (cur) {
      parent = costCentersMap[cur.parentID];
      if (parent) {
        result.push(parent);
      }
      if (includeSelf) {
        result.push(cur);
      }
      cur = parent;
    }
  });

  return uniqBy(result, "ID");
};

/**
 * Returns a new array of costCenters with a normalized (lowercased) path by
 * name. For example, the following costCenter 'bar', will have
 * 'company/foo/bar' as its path.
 *   - Company
 *     -- Foo
 *       -- Bar
 * @param costCenters
 * @returns {[]}
 */
export const injectPath = (costCenters) => {
  const costCentersMap = keyBy(cloneDeep(costCenters), "ID");
  const ccs = [];
  forEach(costCentersMap, (costCenter) => {
    costCenter.path = getPath(costCentersMap, costCenter);
    ccs.push(costCenter);
  });
  return ccs;
};

/**
 * Given a costCenters map keyed by ID, finds the path for a given costCenter.
 * @param costCentersMap
 * @param costCenter
 * @returns {string}
 */
export const getPath = (costCentersMap, costCenter) => {
  let path = costCenter.name.toLowerCase();
  let cur = costCenter;
  while (cur?.parentID) {
    const parent = costCentersMap?.[cur.parentID];

    // It is possible for cost centers to have a parent that we don't have access to.
    // In this case we should ignore the parent cost center.
    if (!parent) {
      break;
    }

    path = `${parent.name.toLowerCase()}/${path}`;
    cur = parent;
  }
  return path;
};

export const getCostCenterDialogMessages = {
  hasSpenders: () =>
    "In order to deactivate a cost center, there must not be any users assigned to it.",
  wouldHaveDuplicate: (name) =>
    `Cost Center ${name} cannot be deactivated. That would result in duplicate cost centers.`,
};
