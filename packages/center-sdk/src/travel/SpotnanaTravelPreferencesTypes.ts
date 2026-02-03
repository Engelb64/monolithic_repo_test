import spotnanaAlliances from "./spotnanaAlliances.json";
import spotnanaMealPreferences from "./spotnanaMealPreferences.json";
import spotnanaNumberOfStops from "./spotnanaNumberOfStops.json";
import spotnanaSeatLocations from "./spotnanaSeatLocations.json";

type IPreferenceType = {
  ID: string;
  name: string;
};

type IStopsPreferences = {
  ID: number;
  name: string;
};

export type ISpotnanaTravelPreferences = {
  alliances: IPreferenceType[];
  inclMealPrefs: IPreferenceType[];
  numOfStops: IStopsPreferences[];
  seatLocations: IPreferenceType[];
};

export class SpotnanaTravelPreferencesTypes {
  private static spotnanaTravelPreferencesTypes: ISpotnanaTravelPreferences;

  private static getAlliancesValues(): IPreferenceType[] {
    const { alliances } = spotnanaAlliances;
    return alliances;
  }

  private static getMealPreferencesValues(): IPreferenceType[] {
    const { inclMealPrefs } = spotnanaMealPreferences;
    return inclMealPrefs;
  }

  private static getNumberOfStopsValues(): IStopsPreferences[] {
    const { numOfStops } = spotnanaNumberOfStops;
    return numOfStops;
  }

  private static getSeatLocationsValues(): IPreferenceType[] {
    const { seatLocations } = spotnanaSeatLocations;
    return seatLocations;
  }

  static getTravelPreferencesTypes(): ISpotnanaTravelPreferences {
    if (!SpotnanaTravelPreferencesTypes.spotnanaTravelPreferencesTypes) {
      const numOfStops: any = SpotnanaTravelPreferencesTypes.getNumberOfStopsValues();
      const alliances = SpotnanaTravelPreferencesTypes.getAlliancesValues();
      const seatLocations = SpotnanaTravelPreferencesTypes.getSeatLocationsValues();
      const inclMealPrefs = SpotnanaTravelPreferencesTypes.getMealPreferencesValues();
      SpotnanaTravelPreferencesTypes.spotnanaTravelPreferencesTypes = {
        numOfStops,
        alliances,
        seatLocations,
        inclMealPrefs,
      };
    }
    return SpotnanaTravelPreferencesTypes.spotnanaTravelPreferencesTypes;
  }
}
