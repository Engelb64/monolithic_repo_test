import CarRentalClassMapper from "../../CarRentalClassMapper";
import AbstractHandler from "../Handler";

export default class FirstLetterNameHandler extends AbstractHandler {
  public handle(carCode: string): string {
    const searchKey = carCode?.[0]?.toUpperCase();
    if (searchKey) {
      const category = CarRentalClassMapper.matrixACRISS.category?.[searchKey];

      if (category) return category;
    }

    return super.handle(carCode);
  }
}
