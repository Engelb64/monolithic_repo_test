import AbstractHandler from "../Handler";

export default class TwoLetterTypeHandler extends AbstractHandler {
  public handle(carCode: string): string {
    if (carCode?.length >= 2) {
      const searchKey = carCode?.slice(0, 2)?.toUpperCase();

      const mappingScheme: Record<string, string> = {
        PF: "PREMIUM",
        UF: "PREMIUM",
        UV: "PREMIUM",
        PV: "PREMIUM",
        LF: "LUXURY",
        WF: "LUXURY",
        LV: "LUXURY",
        WV: "LUXURY",
        MV: "MINIVAN",
      };

      const type = mappingScheme[searchKey];

      if (type) return type;
    }

    return super.handle(carCode);
  }
}
