import { getUserLocation, prioritizeLocation } from "../location";

const mockAuthShipping = {
  billingAddress: {
    address1: "1250 1st Ave S",
    city: "Seattle",
    state: "WA",
    postalCode: "98134",
    country: "USA",
  },
  organization: {
    shippingAddress: {
      address1: "855 106th Ave NE, #200",
      city: "Bellevue",
      state: "WA",
      postalCode: "98004",
      country: "USA",
    },
  },
};

const mockAuthBilling = {
  billingAddress: {
    address1: "1250 1st Ave S",
    city: "Seattle",
    state: "WA",
    postalCode: "98134",
    country: "USA",
  },
  organization: {},
};

describe("utils/location", () => {
  it("should return the correct default location", async () => {
    const mockGeolocationSuccess = {
      getCurrentPosition: jest.fn().mockImplementation((resolve) => resolve(null)),
    };
    globalThis.navigator.geolocation = mockGeolocationSuccess;
    await expect(prioritizeLocation(mockAuthShipping)).resolves.toBe(
      mockAuthShipping.organization.shippingAddress,
    );
    await expect(prioritizeLocation(mockAuthBilling)).resolves.toBe(mockAuthBilling.billingAddress);
  });
  it("should return the user's location if permission is granted", async () => {
    const mockGeolocationSuccess = {
      getCurrentPosition: jest.fn().mockImplementationOnce((resolve) =>
        resolve({
          coords: {
            latitude: 51.1,
            longitude: 45.3,
          },
        }),
      ),
    };
    globalThis.navigator.geolocation = mockGeolocationSuccess;
    await expect(getUserLocation()).resolves.toStrictEqual({
      lat: 51.1,
      lng: 45.3,
    });
    const mockGeolocationError = {
      getCurrentPosition: jest.fn().mockImplementationOnce((_, reject) => reject()),
    };
    globalThis.navigator.geolocation = mockGeolocationError;
    await expect(getUserLocation()).resolves.toBe(undefined);
  });
});
