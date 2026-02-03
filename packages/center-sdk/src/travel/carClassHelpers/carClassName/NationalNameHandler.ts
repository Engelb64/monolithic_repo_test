import CarRentalClassMapper from "../../CarRentalClassMapper";
import AbstractHandler from "../Handler";

export default class NationalNameHandler extends AbstractHandler {
  public handle(carCode: string): string {
    const name = CarRentalClassMapper.matrixNational[carCode];

    if (CarRentalClassMapper.isNational(carCode) && name) return name;

    return super.handle(carCode);
  }
}
