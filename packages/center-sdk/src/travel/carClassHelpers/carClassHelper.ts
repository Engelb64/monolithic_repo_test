import FirstLetterNameHandler from "./carClassName/FirstLetterNameHandler";
import NationalNameHandler from "./carClassName/NationalNameHandler";
import TwoLetterNameHandler from "./carClassName/TwoLetterNameHandler";
import FirstLetterTypeHandler from "./carClassType/FirstLetterTypeHandler";
import NationalTypeHandler from "./carClassType/NationalTypeHandler";
import SecondLetterTypeHandler from "./carClassType/SecondLetterTypeHandler";
import TwoLetterTypeHandler from "./carClassType/TwoLetterTypeHandler";

const nationalType = new NationalTypeHandler();
const twoLetterType = new TwoLetterTypeHandler();
const secondLetterType = new SecondLetterTypeHandler();
const firstLetterType = new FirstLetterTypeHandler();
nationalType.setNext(twoLetterType).setNext(secondLetterType).setNext(firstLetterType);

const nationalName = new NationalNameHandler();
const twoLetterName = new TwoLetterNameHandler();
const firstLetterName = new FirstLetterNameHandler();
nationalName.setNext(twoLetterName).setNext(firstLetterName);

export function getCarClassType(code: string): string {
  return nationalType.handle(code);
}

export function getCarClassName(code: string): string {
  return nationalName.handle(code);
}
