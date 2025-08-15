export const getUserLocation = async () => {
  try {
    const pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject);
    });

    const lng = pos?.coords?.longitude;
    const lat = pos?.coords?.latitude;

    if (lng && lat) {
      return {
        lng,
        lat,
      };
    }

    return null;
  } catch (err) {
    console.log(err);
  }
};

export const prioritizeLocation = async (authUser, usePrioritizeLocation, isRouteFilled) => {
  let browserLocation;
  if (usePrioritizeLocation && !isRouteFilled) {
    browserLocation = await getUserLocation();
  }
  // if the user does not allow geolocation usage
  if (!browserLocation) {
    const orgAddress = authUser?.organization?.shippingAddress;
    const billingAddress = authUser?.billingAddress;
    if (orgAddress) {
      return orgAddress;
    }
    if (billingAddress) {
      return billingAddress;
    }
  }
  return browserLocation;
};
