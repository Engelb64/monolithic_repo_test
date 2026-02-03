import _ from "lodash";

import { CIDError, type IContext } from "@core/common";

import { getMap, getMapFromService } from "./cache";
import { injectValues } from "./injector";
import type { IInjection, ItemMap, Service } from "./types";

export { type IInjection, type Service } from "./types";
export { overrideService, clearCache } from "./cache";

type IServiceData = {
  properties: string[];
  service: Service;
};

function getServices(injections: IInjection[]): IServiceData[] {
  const services: IServiceData[] = [];
  const serviceMap: Record<string, string[]> = {};

  for (const { injectValue, reqProps, service } of injections) {
    if (!serviceMap[service]) {
      serviceMap[service] = [];
    }

    if (reqProps !== undefined) {
      for (const prop of reqProps) {
        serviceMap[service]?.push(prop);
      }
    }

    if (typeof injectValue === "string") {
      serviceMap[service]?.push(injectValue);
    } else if (!reqProps === undefined) {
      throw new Error("When providing a function to injectVaue, reqProps is required.");
    }
  }

  const serviceNames = _.keys(serviceMap);

  for (const name of serviceNames) {
    const serviceData = {
      service: name as Service,
      properties: _.uniq(serviceMap[name]),
    };
    services.push(serviceData);
  }

  return services;
}

// https://stackoverflow.com/questions/64928212/how-to-use-promise-allsettled-with-typescript
// https://stackoverflow.com/questions/69435317/assertion-function-that-returns-a-value
// https://github.com/microsoft/TypeScript/issues/34523
// Bravo TypeScript 🤦
const assertAllFulfilled: <T>(
  results: PromiseSettledResult<T>[],
  errorMessage: string,
) => asserts results is PromiseFulfilledResult<T>[] = <T>(
  results: PromiseSettledResult<T>[],
  errorMessage: string,
) => {
  if (results.some(({ status }) => status === "rejected")) {
    throw new CIDError(errorMessage, {
      cause: results
        .filter((input): input is PromiseRejectedResult => input.status === "rejected")
        .map(({ reason }) => reason),
    });
  }
};

/**
 * 	inject takes a target to mutate, a list of injections to make, an orgID, and an IContext. The injections are an array of
 * 	IInjection objects which  contain these properties:
 *		path: (string)  a path on the target object which should end in an object containing an ID. If the path contains an
 *			array, "[*]" can be used to indicate that all indeces under that array should be injected into.
 *		service: (string) a service (e.g. users) which is known to the injector.
 *		IDName: (string) the name of the ID property which is on the object that was found via the given path
 *	 	injectName: (string) the name of the variable to be injected
 *		injectValue: (string | fn) either a string which is the property on the service object from which to take
 *			the injection data, or a function describing how to derive the data from the service object. A function
 *			is given the service object as a parameter.
 *		reqProps: (Array<string>) optional if injectValue is a string, required if it's a function. Lists the
 *			properties required by the function which will be cached.
 *
 * 	The given ctx must contain a lambdaServiceRequest as a dependency.
 */
export async function inject(
  target: Object | Object[],
  injections: IInjection[],
  orgID: string,
  ctx: IContext,
): Promise<void> {
  const services = getServices(injections);
  const mapResults = await Promise.allSettled(
    services.map(({ service, properties }: IServiceData) =>
      getMap(orgID, service, properties, ctx),
    ),
  );

  assertAllFulfilled<ItemMap>(mapResults, "Failed to get data for cache injector");

  const maps = mapResults.map(({ value }) => value);

  const mapOfMaps = services.reduce((acc, { service }, i) => ((acc[service] = maps[i]), acc), {});

  if (Array.isArray(target)) {
    for (const item of target) {
      injectValues(item, mapOfMaps, injections);
    }
  } else {
    injectValues(target, mapOfMaps, injections);
  }
}

/**
 *	extract takes a service (e.g. costCenters) which is known to the cache; properties are the
 *	properties that need to be returned and will be cached for later, an optional ID if a single item is needed,
 *	and an IContext.
 *
 *	If an ID is provided, but not found in the cache, cid-cache-injector will refetch and try again. If the item
 *	is still not found, null is returned.
 */
export async function extract(
  service: Service,
  properties: string[],
  orgID: string,
  ID: string | null,
  ctx: IContext,
): Promise<any | any[] | null> {
  let map = await getMap(orgID, service, properties, ctx);

  if (ID !== null) {
    let object = map[ID];

    // Could it have been created after it was cached?
    if (object === undefined) {
      // recache and retry
      map = await getMapFromService(orgID, service, properties, ctx);
      object = map[ID];

      if (object === undefined) {
        return null;
      }
    }
    return object;
  }

  return _.values(map);
}
