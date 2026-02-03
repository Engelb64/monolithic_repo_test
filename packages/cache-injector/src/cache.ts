import _ from "lodash";

import type { IContext } from "@core/common";

import type { ItemMap, Service } from "./types";

const serviceVersionNumber = "3.0";
const cacheRetentionMS = 300_000; // 5 minutes

let serviceOverrides: Record<string, serviceOverride> = {};
let orgItemCache: _.Dictionary<IOrgCache> = {};

// If we ever decide to compile to ES6 modules, this module might be reloaded between calls
// and we could lose the cache. Making it a global will ensure that we always have it as long
// as the lambda is running.
const namespace = "CID-cache-injector";
const cache = "orgItemCache";
const overrides = "serviceOverrides";
const global = (0, eval)("this");
if (global[namespace] === undefined) {
  global[namespace] = {
    [cache]: orgItemCache,
    [overrides]: serviceOverrides,
  };
} else {
  orgItemCache = global[namespace][cache];
  serviceOverrides = global[namespace][overrides];
}

type serviceOverride = {
  costCenters?: () => Promise<any[]>;
  expenseTypes?: () => Promise<any[]>;
  users?: () => Promise<any[]>;
};

type IOrgCache = {
  costCenters?: ICacheItem;
  expenseTypes?: ICacheItem;
  users?: ICacheItem;
};

type ICacheItem = {
  map: ItemMap;
  properties: string[];
  timeStamp: Date;
};

const defaultProperties = {
  costCenters: ["ID", "name"],
  expenseTypes: ["ID", "name"],
  users: ["ID", "firstName", "lastName"],
};

function hasProperties(required: string[], cached: string[]) {
  const cachedSet = new Set(cached);
  return required.every((req) => cachedSet.has(req));
}

function getCachedMap(orgID: string, service: Service, properties: string[]): ItemMap | null {
  const cacheEntry: ICacheItem | undefined = orgItemCache[orgID]?.[service];

  if (cacheEntry === undefined) {
    return null;
  }
  if (!hasProperties(properties, cacheEntry.properties)) {
    return null;
  }
  if (Date.now() - cacheEntry.timeStamp.valueOf() > cacheRetentionMS) {
    return null;
  }

  return cacheEntry.map;
}

function getCachedProperties(orgID: string, service: Service): string[] | null {
  return orgItemCache[orgID]?.[service]?.properties ?? null;
}

function getOverride(orgID: string, service: Service) {
  return serviceOverrides[orgID]?.[service];
}

function cacheItem(orgID: string, service: Service, items: ItemMap, properties: string[]): void {
  const allProps = _.union(properties, defaultProperties[service]);
  const entry = {
    timeStamp: new Date(),
    properties: allProps,
    map: items,
  };

  _.set(orgItemCache, `${orgID}.${service}`, entry);
}

function trimProperties(object: any, properties: string[]): unknown {
  const trimmedObject = {};

  if (!properties.includes("ID")) {
    properties.push("ID");
  }

  for (const property of properties) {
    const pValue = _.get(object, property);
    _.set(trimmedObject, property, pValue);
  }

  return trimmedObject;
}

function getLambdaFunctionNameAndPath(service: Service, version: string, env: string) {
  switch (service.toLocaleLowerCase()) {
    case "expensetypes":
      return [`expenses-v${version.replace(".", "-")}-${env}`, `/v${version}/expensetypes`];
    case "costcenters":
    case "users":
      return [
        `${service.toLocaleLowerCase()}-v${version.replace(".", "-")}-${env}`,
        `/v${version}/private`,
      ];
    default:
      throw new Error(`Unknown item type recieved in lambda request: ${service}`);
  }
}

/**
 *	overrideService takes an orgID, a service known to the cache (e.g. expenseTypes) and an async callback
 *	function which should resolve to an array representing the data to be cached/injected.
 *
 * 	services overridden with this function will call the given function instead of using the builtin
 *	calls to the lambda service request.
 */
export function overrideService(orgID: string, service: Service, override: () => Promise<any[]>) {
  if (serviceOverrides[orgID] === undefined) {
    serviceOverrides[orgID] = {};
  }
  // @ts-expect-error this needs to be looked at
  serviceOverrides[orgID][service] = override;
}

/**
 *	clearCache takes an orgID and a service and clears the cache of the corresponding org. If a service is
 *	given, than only that service is deleted, and the rest of the cache remains.
 */
export function clearCache(orgID: string, service?: Service) {
  if (service === undefined) {
    delete orgItemCache[orgID];
  } else {
    delete orgItemCache[orgID]?.[service];
  }
}

export async function getMapFromService(
  orgID: string,
  service: Service,
  properties: string[],
  ctx: IContext,
): Promise<ItemMap> {
  const env = ctx.env as string;
  const lambdaRequest = ctx.params?.LambdaServiceRequest;
  const [lambdaFunctionName, path] = getLambdaFunctionNameAndPath(
    service,
    serviceVersionNumber,
    env,
  );

  if (env == undefined) {
    throw new Error("A context was provided without an env.");
  }

  let items: any[];

  if (lambdaRequest === undefined) {
    throw new Error("LambdaServiceRequest is a required dependency but was not found.");
  }

  const srcOverride = getOverride(orgID, service);
  if (srcOverride) {
    ctx.logger?.verbose(`Retrieving ${service} in ${orgID} via provided override function.`);
    items = await srcOverride();
  } else {
    ctx.logger?.verbose(`Retrieving ${service} in ${orgID} via lambda request.`);
    // @ts-expect-error this needs to be looked at
    const request = new lambdaRequest(lambdaFunctionName, "GET", path, ctx);

    switch (service) {
      case "costCenters":
        request.queryParams = { limit: -1, archived: true };
        break;

      case "expenseTypes":
        request.queryParams = { limit: -1, showdeleted: true };
        break;

      case "users":
        request.queryParams = { limit: -1, archived: true };
        break;

      default:
        request.queryParams = { limit: -1 };
        break;
    }

    // ctx.user.hasRole MUST be always reliably available.
    // ctx.user is not some random user data received from database or network.
    // It is deliberately put into context by our code
    // and MUST be wrapped into class/object that implements IUser
    if (ctx.user?.hasRole("CR")) {
      request.queryParams = request.queryParams ? request.queryParams : {};
      request.queryParams.orgid = orgID;
    }

    if (properties?.length) {
      request.queryParams.properties = properties.join(",");
    }

    const data = await request.send();
    items = data.items || data;
  }

  // Keep old cached props incase they contain than the current query does.
  const givenProps = properties.length ? properties : defaultProperties[service];
  const oldProps = getCachedProperties(orgID, service) ?? [];
  const keepProps = _.union(oldProps, givenProps);

  items = items.map((item) => trimProperties(item, keepProps));

  const itemsMap = _.keyBy(items, "ID");

  cacheItem(orgID, service, itemsMap, properties);

  return itemsMap;
}

export async function getMap(
  orgID: string,
  service: Service,
  properties: string[] | null,
  ctx: IContext,
): Promise<ItemMap> {
  let map: ItemMap | null = getCachedMap(orgID, service, properties ?? []);

  if (map === null) {
    map = await getMapFromService(orgID, service, properties ?? [], ctx);
  } else {
    ctx.logger?.verbose(`Retrieving ${service} in ${orgID} via cached results.`);
  }

  return map;
}
