import AbstractHandler from "../Handler";

export default class SecondLetterTypeHandler extends AbstractHandler {
  public handle(carCode: string): string {
    if (carCode?.length >= 2) {
      const searchKey = carCode?.slice(1, 2)?.toUpperCase();

      const mappingScheme: Record<string, string> = {
        F: "SUV",
        V: "VAN",
        S: "SPORTS",
        T: "CONVERTIBLE",
        X: "SPECIAL",
        Q: "PICKUP",
        P: "PICKUP",
        R: "RECREATIONAL_VEHICLE",
      };

      const type = mappingScheme[searchKey];

      if (type) return type;
    }

    return super.handle(carCode);
  }
}
