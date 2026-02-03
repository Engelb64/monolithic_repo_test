import CarRentalClassMapper from "../../CarRentalClassMapper";
import AbstractHandler from "../Handler";

export default class NationalTypeHandler extends AbstractHandler {
  public handle(carCode: string): string {
    if (CarRentalClassMapper.isNational(carCode)) {
      const mappingNationalScheme: Record<string, string> = {
        "0001": "MINI",
        "0002": "MINI",
        "0003": "ECONOMY",
        "0004": "COMPACT",
        "0005": "MID_SIZE",
        "0006": "MID_SIZE",
        "0007": "STANDARD",
        "0008": "FULL_SIZE",
        "0009": "LUXURY",
        "0010": "PREMIUM",
        "0011": "MINIVAN",
        "0012": "VAN",
        "0013": "VAN",
        "0014": "VAN",
        "0015": "VAN",
        "0016": "SPECIAL",
        "0017": "SPECIAL",
        "0018": "SPECIAL",
        "0019": "SPECIAL",
        "0020": "MINI",
        "0021": "OTHER",
        "0022": "STANDARD",
        "0023": "SPECIAL",
        "0024": "LUXURY",
        "0025": "PICKUP",
        "0026": "PICKUP",
        "0027": "SUV",
        "0028": "SUV",
        "0029": "SUV",
        "0030": "SUV",
        "9999": "ECONOMY",
      };

      const type = mappingNationalScheme[carCode];

      if (type) return type;
    }

    return super.handle(carCode);
  }
}
