import CarRentalClassMapper from "../../CarRentalClassMapper";
import AbstractHandler from "../Handler";

export default class TwoLetterNameHandler extends AbstractHandler {
  public handle(carCode: string): string {
    const searchKey = carCode?.slice(0, 2)?.toUpperCase();
    if (carCode?.length >= 2 && searchKey) {
      const name = CarRentalClassMapper.matrixACRISS.carClass?.[searchKey];

      if (name) return name;
    }

    return super.handle(carCode);
  }
}
