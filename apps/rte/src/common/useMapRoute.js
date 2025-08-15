import { useMemo, useRef } from "react";
import _ from "lodash";

import usePrevious from "./usePrevious";

const useMapRoute = (currentRoute) => {
  const previousRoute = usePrevious(currentRoute);
  const previousRouteForMapRef = useRef();

  const filterEmptyPoints = (route) =>
    route?.filter((point) => _.isObject(point.location) || !_.isEmpty(point.location?.trim())) ??
    [];

  const areRoutesEqual = (route1, route2) => {
    // compare origins
    const areOriginsEqual = _.isEqual(_.first(route1), _.first(route2));
    if (!areOriginsEqual) return false;
    // compare destinations
    const areDestinationsEqual = _.isEqual(route1.at(-1), route2.at(-1));
    if (!areDestinationsEqual) return false;
    // if origin and destination points are equal, then compare entire routes but after empty waypoints are filtered
    const previousFilteredRoute = filterEmptyPoints(previousRoute);
    const currentFilteredRoute = filterEmptyPoints(currentRoute);
    return _.isEqual(previousFilteredRoute, currentFilteredRoute);
  };

  const { currentRouteForMap, isRouteChanged } = useMemo(
    () => {
      if (!_.isEmpty(previousRoute) && areRoutesEqual(previousRoute, currentRoute)) {
        return {
          currentRouteForMap: previousRouteForMapRef.current,
          isRouteChanged: false,
        };
      }

      // eslint-disable-next-line no-console
      console.log("Current route", currentRoute);
      const mapData = currentRoute.map((stop, index) => {
        let location = stop.location ?? stop.label ?? "";
        if (stop.ID) {
          location = { placeId: stop.ID };
        }

        if (index === 0 || index === currentRoute.length - 1) {
          return location;
        }

        return {
          location,
          stopover: true,
        };
      });

      const resultRoute = {
        origin: _.first(mapData),
        waypoints: filterEmptyPoints(mapData.slice(1, -1)),
        destination: mapData.at(-1),
      };

      previousRouteForMapRef.current = resultRoute;

      return {
        currentRouteForMap: resultRoute,
        isRouteChanged: true,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentRoute],
  );

  return { currentRouteForMap, isRouteChanged };
};

export default useMapRoute;
