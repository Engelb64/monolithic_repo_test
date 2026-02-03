import _ from "lodash";

export const performSort = function (properties: any[], sortOrders: any[], items: any[]) {
  items = _.orderBy(items, properties, sortOrders);
  return items;
};
