import AbstractHandler from "../Handler";

export default class FirstLetterTypeHandler extends AbstractHandler {
  public handle(carCode: string): string {
    const searchKey = carCode?.[0]?.toUpperCase();
    if (searchKey) {
      const mappingScheme: Record<string, string> = {
        M: "MINI",
        N: "MINI",
        E: "ECONOMY",
        H: "ECONOMY",
        C: "COMPACT",
        D: "COMPACT",
        I: "MID_SIZE",
        J: "MID_SIZE",
        S: "STANDARD",
        R: "STANDARD",
        F: "FULL_SIZE",
        G: "FULL_SIZE",
        P: "PREMIUM",
        U: "PREMIUM",
        L: "LUXURY",
        W: "LUXURY",
        O: "OTHER",
        X: "SPECIAL",
      };

      const type = mappingScheme[searchKey];

      if (type) return type;
    }

    return super.handle(carCode);
  }
}
