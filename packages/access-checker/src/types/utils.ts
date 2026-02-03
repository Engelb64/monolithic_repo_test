export type FlattenLiterals<T> = T extends string
  ? T
  : T extends object
    ? {
        [K in keyof T]: FlattenLiterals<T[K]>;
      }[keyof T]
    : never;
