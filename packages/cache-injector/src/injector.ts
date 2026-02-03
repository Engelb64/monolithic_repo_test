import _ from "lodash";

import type { IInjection, ItemMap } from "./types";

// We are ultimately looking for one or more (if there are arrays) nested objects which contain
// some ID to enhance. This function either gets that object or, if there are arrays betweeen the
// target object and the nested object, it recurses and returns the objects it can finally get to.
function getNestedObjects(obj: any, path: string): any[] {
  const nestedArrayIdx = path.indexOf("[*]");
  const objects: any[] = [];
  if (path === "") return [obj];
  if (nestedArrayIdx === -1) {
    return [_.get(obj, path)];
  }

  const pathToArr = path.slice(0, nestedArrayIdx);
  const arr = _.get(obj, pathToArr);

  if (!arr) {
    return [];
  }

  // recurse over each listed object
  for (const subObj of arr) {
    let nestedObjects;
    const subPath = _.trim(path.slice(nestedArrayIdx + 3), ".");

    nestedObjects = getNestedObjects(subObj, subPath);

    // keep objects array flat
    for (const finalObject of nestedObjects) {
      objects.push(finalObject);
    }
  }

  return objects;
}

export function injectValues(
  target: Object,
  itemMap: Record<string, ItemMap>,
  injections: IInjection[],
) {
  for (const { path, IDName, service, injectName, injectValue, reqProps } of injections) {
    const nestedObjects = getNestedObjects(target, path);

    for (const nestedObject of nestedObjects) {
      if (nestedObject?.[IDName]) {
        const ID = nestedObject[IDName];
        let data = itemMap[service]?.[ID];

        if (_.isString(injectValue)) {
          nestedObject[injectName] = data ? data[injectValue] : null;
        } else if (_.isFunction(injectValue)) {
          data =
            data ??
            reqProps?.reduce((newData: any, prop) => {
              newData[prop] = null;
              return newData;
            }, {});
          nestedObject[injectName] = injectValue(data);
        } else {
          throw new Error("Injection value recieved that was not of a usable type.");
        }
      }
    }
  }
}
