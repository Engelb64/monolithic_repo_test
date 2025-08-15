import _ from "lodash";

export const Helper = {
  getRandomElementFromArray<T>(arr: T[]): T {
    const randomIndex = Math.floor(Math.random() * (arr.length - 1));

    return arr[randomIndex]!;
  },

  getStringWithPrefix(field: { name: string; alias?: string }): string {
    const strForConvert = _.has(field, "alias") ? _.get(field, "alias") : _.get(field, "name");
    // @ts-expect-error TS18048
    const convertedStr = strForConvert[0]?.toUpperCase() + strForConvert.slice(1);

    return `selected${convertedStr}`;
  },
};
