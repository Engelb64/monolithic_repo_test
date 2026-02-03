import _ from "lodash";

import type { IHierarchyNode } from "../interfaces/HierarchyNode";

export abstract class Hierarchy {
  nodeCount = 0;
  nodeMap: any = {};
  root!: IHierarchyNode;

  constructor(nodes: IHierarchyNode[]) {
    if (!_.isArray(nodes)) {
      throw new Error("Input is not an array of cost centers.");
    }

    this.nodeCount = nodes.length;

    //Create a map of the cost centers.
    _.forEach(nodes, (node: IHierarchyNode) => {
      //Map the node.
      this.nodeMap[node.ID] = node;

      //Init some properties on the node, since they won't be included in the event data.
      const currentNode = this.nodeMap[node.ID];
      currentNode.children = [];
      currentNode.isParent = false;

      //If the node has a parent, then mark the parent, and add this node as a child.
      if (currentNode.parentID) {
        const parentNode = this.nodeMap[node.parentID];

        parentNode.isParent = true;

        if (!parentNode.children.includes(node.ID)) {
          parentNode.children.push(node.ID);
        }
      } else {
        if (this.root) {
          throw new Error("Hierarchy has multiple roots.");
        }
        this.root = currentNode;
      }
    });
  }

  find = (ID: string) => {
    return this.nodeMap[ID];
  };

  getAncestors(nodeID: any): string[] {
    const currentNode = this.nodeMap[nodeID];

    let i = 0;
    let p = currentNode;
    const result: any[] = [];

    //Walk the hierarchy, but make sure we don't get stuck in circular reference.
    while (i < this.nodeCount) {
      if (!p.parentID) break;

      result.push(p.parentID);
      p = this.nodeMap[p.parentID];
      i++;
    }

    return result;
  }

  getAllTerminalNodes() {
    const leafNodes: any[] = [];
    _.forEach(this.nodeMap, (node: any) => {
      if (!node.children || node.children.length === 0) {
        leafNodes.push(node);
      }
    });

    return leafNodes;
  }

  getTerminalNodes(costCenterID: any) {
    const terminalNodes: any[] = [];

    function getChildNodes(nodeMap: Record<string, any>, costCenterID: string | number) {
      const costCenter = nodeMap[costCenterID];

      if (costCenter.children.length === 0) {
        terminalNodes.push(costCenter);
      }

      _.forEach(costCenter.children, (costCenterID) => {
        getChildNodes(nodeMap, costCenterID);
      });
    }

    getChildNodes(this.nodeMap, costCenterID);

    return terminalNodes;
  }

  forEachAncestor(startNodeID: string, callback: any) {
    let i = 0;
    let node = this.nodeMap[startNodeID];

    //Walk the hierarchy, but make sure we don't get stuck in circular reference.
    while (i < this.nodeCount) {
      if (!node.parentID) break;

      //Get to the parent node, and invoke the callback.
      node = this.nodeMap[node.parentID];
      callback(node);
      i++;
    }
  }
}
