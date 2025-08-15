import { useEffect, useMemo, useState } from "react";

import featureFlags from "../utils/featureFlags";
import { prioritizeLocation } from "../utils/location";
import { userHasFeatures } from "./userHasFeatures";

export const useMapLocation = (
  authUser,
  isMileage,
  usePrioritizeLocation,
  isRouteFilled,
  isCalculatedDistanceMode,
) => {
  // TODO: we need more information in end state to know if we will use map
  // to calculate, but won't be present until future stories.
  // These flags won't be turned on prior to that info, so using
  // as an effective guard to incrementally deploy
  const mapsEnabled = useMemo(
    () =>
      (userHasFeatures(authUser.toggles, [featureFlags.MILEAGE_MAP_CALCULATION]) ||
        isCalculatedDistanceMode) &&
      isMileage,
    [authUser, isMileage, isCalculatedDistanceMode],
  );

  const [defaultLocation, setDefaultLocation] = useState();

  const [googleApiIsLoaded, setGoogleApiIsLoaded] = useState(
    Boolean(window.google?.maps?.places?.PlacesService),
  );
  const onGoogleApiLoaded = () => {
    if (!googleApiIsLoaded) setGoogleApiIsLoaded(true);
  };

  useEffect(() => {
    if (mapsEnabled) {
      (async () => {
        const address = await prioritizeLocation(authUser, usePrioritizeLocation, isRouteFilled);
        if (address) {
          if (address.lat && address.lng) {
            return setDefaultLocation(address);
          }
          if (
            window.google?.maps?.places?.PlacesService &&
            address.postalCode &&
            address.city &&
            address.country
          ) {
            let response;
            try {
              const service = new window.google.maps.places.PlacesService(
                document.createElement("div"),
              );
              const request = {
                query: `${address.postalCode} ${address.city} ${address.country}`,
              };

              response = await new Promise((resolve, reject) => {
                service.textSearch(request, (results, status) => {
                  if (status !== "OK") reject(status);
                  resolve(results);
                });
              });

              if (response?.[0]?.geometry?.location) {
                return setDefaultLocation(response[0].geometry.location);
              }
            } catch (err) {
              window.console.error(err, { response });
            }
          }
        }
        return setDefaultLocation(null);
      })();
    }
  }, [authUser, mapsEnabled, usePrioritizeLocation, isRouteFilled, googleApiIsLoaded]);

  return {
    defaultLocation,
    mapsEnabled,
    onGoogleApiLoaded,
  };
};
