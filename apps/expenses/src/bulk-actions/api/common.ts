export const isValueInEnum = (value: string, enumeration: Record<string, string>): boolean => {
  return Object.values(enumeration).includes(value);
};
