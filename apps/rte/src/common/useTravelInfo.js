/* eslint-disable react-hooks/exhaustive-deps */
import { useEffect } from "react";
import gql from "graphql-tag";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";

import { AIRLINES } from "../components/Expenses/IssuingCarrierField";
import {
  AIR_PREFS_FRAGMENT,
  EMAIL_PREFS_FRAGMENT,
  LOYALTY_BOOKING_PROGRAM_FRAGMENT,
  LOYALTY_PROGRAM_FRAGMENT,
  TMC_TRAVELER_FRAGMENT,
} from "../services/graphql/fragments";

export const GET_PAGE_CONTEXT = gql`
  query travelerMe($tmc: String) {
    travelerMe(tmc: $tmc) {
      spotnana {
        ...TmcTravelerFragment
      }
    }
    travelPreferencesMe(tmc: $tmc) {
      spotnana {
        preferences {
          airPref {
            ...AirPrefFragment
          }
        }
      }
    }
    emailPreferencesMe(tmc: $tmc) {
      ...EmailPrefFragment
    }
    loyaltyProgramsMe(tmc: $tmc) {
      ...LoyaltyFragment
    }
  }
  ${TMC_TRAVELER_FRAGMENT}
  ${AIR_PREFS_FRAGMENT}
  ${EMAIL_PREFS_FRAGMENT}
  ${LOYALTY_PROGRAM_FRAGMENT}
`;

export const GET_PAGE_CONTEXT_BY_ID = gql`
  query travelerByID($tmc: String, $userID: ID!) {
    travelerByID(tmc: $tmc, userID: $userID) {
      spotnana {
        ...TmcTravelerFragment
      }
    }
    travelPreferencesByID(tmc: $tmc, userID: $userID) {
      spotnana {
        preferences {
          airPref {
            ...AirPrefFragment
          }
        }
      }
    }
    emailPreferencesByID(tmc: $tmc, userID: $userID) {
      ...EmailPrefFragment
    }
    loyaltyProgramsByID(tmc: $tmc, userID: $userID) {
      ...LoyaltyFragment
    }
  }
  ${TMC_TRAVELER_FRAGMENT}
  ${AIR_PREFS_FRAGMENT}
  ${EMAIL_PREFS_FRAGMENT}
  ${LOYALTY_PROGRAM_FRAGMENT}
`;

export const USER = gql`
  query user($id: ID!) {
    user(id: $id) {
      ID
      firstName
      lastName
    }
  }
`;

export const COUNTRIES = gql`
  query countries {
    countries {
      ID
      isoCode
      code
      name
    }
  }
`;

export const UPDATE_TRAVELER = gql`
  mutation updateTravelerMe($tmc: String, $input: TravelerInput) {
    updateTravelerMe(tmc: $tmc, input: $input) {
      spotnana {
        ...TmcTravelerFragment
      }
    }
  }
  ${TMC_TRAVELER_FRAGMENT}
`;

export const UPDATE_TRAVELER_BY_ID = gql`
  mutation updateTravelerByID($tmc: String, $userID: ID!, $input: TravelerInput) {
    updateTravelerByID(tmc: $tmc, userID: $userID, input: $input) {
      spotnana {
        ...TmcTravelerFragment
      }
    }
  }
  ${TMC_TRAVELER_FRAGMENT}
`;

export const UPDATE_TRAVEL_PREFERENCE = gql`
  mutation updateTravelPreferencesMe($tmc: String, $input: TravelPreferencesInput) {
    updateTravelPreferencesMe(tmc: $tmc, input: $input) {
      spotnana {
        preferences {
          airPref {
            ...AirPrefFragment
          }
        }
      }
    }
  }
  ${AIR_PREFS_FRAGMENT}
`;

export const UPDATE_TRAVEL_PREFERENCE_BY_DI = gql`
  mutation updateTravelPreferencesByID($tmc: String, $userID: ID!, $input: TravelPreferencesInput) {
    updateTravelPreferencesByID(tmc: $tmc, userID: $userID, input: $input) {
      spotnana {
        preferences {
          airPref {
            ...AirPrefFragment
          }
        }
      }
    }
  }
  ${AIR_PREFS_FRAGMENT}
`;

export const UPDATE_EMAIL_PREFERENCE = gql`
  mutation updateEmailPreferencesMe($tmc: String, $input: EmailPreferencesInput) {
    updateEmailPreferencesMe(tmc: $tmc, input: $input) {
      ...EmailPrefFragment
    }
  }
  ${EMAIL_PREFS_FRAGMENT}
`;

export const UPDATE_EMAIL_PREFERENCE_BY_ID = gql`
  mutation updateEmailPreferencesByID($tmc: String, $userID: ID!, $input: EmailPreferencesInput) {
    updateEmailPreferencesByID(tmc: $tmc, userID: $userID, input: $input) {
      ...EmailPrefFragment
    }
  }
  ${EMAIL_PREFS_FRAGMENT}
`;

export const UPDATE_LOYALTY_PROGRAM = gql`
  mutation updateLoyaltyProgramsMe($tmc: String, $input: LoyaltyProgramInput) {
    updateLoyaltyProgramsMe(tmc: $tmc, input: $input) {
      ...LoyaltyFragment
    }
  }
  ${LOYALTY_PROGRAM_FRAGMENT}
`;

export const UPDATE_LOYALTY_PROGRAM_BY_ID = gql`
  mutation updateLoyaltyProgramsByID($tmc: String, $userID: ID!, $input: LoyaltyProgramInput) {
    updateLoyaltyProgramsByID(tmc: $tmc, userID: $userID, input: $input) {
      ...LoyaltyFragment
    }
  }
  ${LOYALTY_PROGRAM_FRAGMENT}
`;

export const GET_AIR_PROGRAMS = gql`
  query airLoyaltyProgramsList($tmc: String) {
    airLoyaltyProgramsList(tmc: $tmc) {
      ...LoyaltyBookingFragment
    }
  }
  ${LOYALTY_BOOKING_PROGRAM_FRAGMENT}
`;

export const GET_HOTEL_PROGRAMS = gql`
  query hotelLoyaltyProgramsList($tmc: String) {
    hotelLoyaltyProgramsList(tmc: $tmc) {
      ...LoyaltyBookingFragment
    }
  }
  ${LOYALTY_BOOKING_PROGRAM_FRAGMENT}
`;

export const GET_CAR_PROGRAMS = gql`
  query carLoyaltyProgramsList($tmc: String) {
    carLoyaltyProgramsList(tmc: $tmc) {
      ...LoyaltyBookingFragment
    }
  }
  ${LOYALTY_BOOKING_PROGRAM_FRAGMENT}
`;

export const TRAVEL_PREFERENCES_TYPES = gql`
  query travelPreferencesTypes($tmc: String) {
    travelPreferencesTypes(tmc: $tmc) {
      numOfStops {
        ID
        name
      }
      alliances {
        ID
        name
      }
      seatLocations {
        ID
        name
      }
      inclMealPrefs {
        ID
        name
      }
    }
  }
`;

export const useUpdateTraveler = (userID) => {
  const variables = {
    tmc: "spotnana",
  };
  if (userID) variables.userID = userID;

  const [updateTraveler, { loading }] = useMutation(
    userID ? UPDATE_TRAVELER_BY_ID : UPDATE_TRAVELER,
    {
      awaitRefetchQueries: true,
      refetchQueries: [
        {
          query: userID ? GET_PAGE_CONTEXT_BY_ID : GET_PAGE_CONTEXT,
          variables,
        },
      ],
      variables,
    },
  );

  return {
    updateTraveler,
    loading,
  };
};

export const useUpdateTravelPrefs = (userID) => {
  const variables = {
    tmc: "spotnana",
  };
  if (userID) variables.userID = userID;

  const [updateTravelPrefs, { loading }] = useMutation(
    userID ? UPDATE_TRAVEL_PREFERENCE_BY_DI : UPDATE_TRAVEL_PREFERENCE,
    {
      awaitRefetchQueries: true,
      refetchQueries: [
        {
          query: userID ? GET_PAGE_CONTEXT_BY_ID : GET_PAGE_CONTEXT,
          variables,
        },
      ],
      variables,
    },
  );

  return {
    updateTravelPrefs,
    loading,
  };
};

export const useUpdateEmailPrefs = (userID) => {
  const variables = {
    tmc: "spotnana",
  };
  if (userID) variables.userID = userID;

  const [updateEmailPrefs, { loading }] = useMutation(
    userID ? UPDATE_EMAIL_PREFERENCE_BY_ID : UPDATE_EMAIL_PREFERENCE,
    {
      awaitRefetchQueries: true,
      refetchQueries: [
        {
          query: userID ? GET_PAGE_CONTEXT_BY_ID : GET_PAGE_CONTEXT,
          variables,
        },
      ],
      variables,
    },
  );

  return {
    updateEmailPrefs,
    loading,
  };
};

export const useUpdateLoyaltyProgram = (userID) => {
  const variables = {
    tmc: "spotnana",
  };
  if (userID) variables.userID = userID;

  const [updateLoyaltyProgram, { loading }] = useMutation(
    userID ? UPDATE_LOYALTY_PROGRAM_BY_ID : UPDATE_LOYALTY_PROGRAM,
    {
      awaitRefetchQueries: true,
      refetchQueries: [
        {
          query: userID ? GET_PAGE_CONTEXT_BY_ID : GET_PAGE_CONTEXT,
          variables,
        },
      ],
      variables,
    },
  );

  return {
    updateLoyaltyProgram,
    loading,
  };
};

export const useGetAllPrograms = () => {
  const air = useQuery(GET_AIR_PROGRAMS, {
    fetchPolicy: "network-only",
    variables: {
      tmc: "spotnana",
    },
  });
  const hotel = useQuery(GET_HOTEL_PROGRAMS, {
    fetchPolicy: "network-only",
    variables: {
      tmc: "spotnana",
    },
  });
  const car = useQuery(GET_CAR_PROGRAMS, {
    fetchPolicy: "network-only",
    variables: {
      tmc: "spotnana",
    },
  });
  return {
    AIR: air?.data?.airLoyaltyProgramsList || [],
    HOTEL: hotel?.data?.hotelLoyaltyProgramsList || [],
    CAR: car?.data?.carLoyaltyProgramsList || [],
    loading: air?.loading && hotel?.loading && car?.loading,
  };
};

export default (userID, isByUserID) => {
  const variables = {
    tmc: "spotnana",
  };

  if (isByUserID) variables.userID = userID;

  const { data, loading, error } = useQuery(
    isByUserID ? GET_PAGE_CONTEXT_BY_ID : GET_PAGE_CONTEXT,
    {
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-first",
      variables,
    },
  );

  const {
    data: countriesData,
    loading: loadingCountries,
    error: errorCountries,
  } = useQuery(COUNTRIES);

  const {
    data: airlinesData,
    loading: loadingAirlines,
    error: errorAirlines,
  } = useQuery(AIRLINES, {
    fetchPolicy: "cache-first",
  });

  const [getUser, { data: userData, loading: loadingUser }] = useLazyQuery(USER, {
    variables: {
      id: userID,
    },
  });
  const traveler = isByUserID ? data?.travelerByID : data?.travelerMe;
  const travelPreferences = isByUserID ? data?.travelPreferencesByID : data?.travelPreferencesMe;
  const emailPreferences = isByUserID ? data?.emailPreferencesByID : data?.emailPreferencesMe;
  const loyaltyPrograms = isByUserID ? data?.loyaltyProgramsByID : data?.loyaltyProgramsMe;

  const dataSpotnana = traveler?.spotnana || {};
  let errorSpotnana = error;
  let isAPIError = false;

  useEffect(() => {
    if (dataSpotnana && !dataSpotnana.name && !userData) {
      getUser();
    }
  }, [data, getUser, userData, error]);

  if (
    errorSpotnana?.message &&
    (errorSpotnana.message.includes("Error getting tmc user ID by tmc") ||
      errorSpotnana.message.includes("Error getting tmc traveler by tmc") ||
      errorSpotnana?.message?.includes("API is unavailable"))
  ) {
    errorSpotnana = null;
    isAPIError = true;
  }

  if (dataSpotnana && !dataSpotnana.name && userData?.user) {
    dataSpotnana.name = {
      given: userData.user.firstName,
      family1: userData.user.lastName,
    };
  }

  const {
    data: preferencesTypes,
    loading: loadingPreferencesTypes,
    error: errorPreferencesTypes,
  } = useQuery(TRAVEL_PREFERENCES_TYPES, { variables });

  return {
    data: dataSpotnana,
    preferences: travelPreferences?.spotnana?.preferences,
    emailPreferences: emailPreferences?.spotnana,
    loyaltyPrograms: loyaltyPrograms?.spotnana || [],
    error: errorSpotnana || errorCountries || errorAirlines || errorPreferencesTypes,
    loading:
      loading || loadingUser || loadingCountries || loadingAirlines || loadingPreferencesTypes,
    userName: userData?.user ? `${userData?.user?.firstName} ${userData?.user?.lastName}` : null,
    countries: countriesData?.countries || [],
    isAPIError,
    airlines: airlinesData?.airlines || [],
    preferencesTypes: preferencesTypes?.travelPreferencesTypes || [],
  };
};
