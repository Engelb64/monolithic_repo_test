/**
 * This file is a near verbatim copy of the MIT-licensed auto-bind code from:
 *
 * https://github.com/sindresorhus/auto-bind/
 *
 * The upstream module is an ESM package, which is not compatible with our existing
 * commonjs infrastructure. This
 *
 * Changes:
 *   - added types from index.d.ts
 *   - added additional types for strict typescript
 *
 * MIT License
 * Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

type Options = {
  /**
	Bind methods except for the given methods.
	*/
  readonly exclude?: readonly (string | RegExp)[];

  /**
	Bind only the given methods.
	*/
  readonly include?: readonly (string | RegExp)[];
};

// Gets all non-builtin properties up the prototype chain.
const getAllProperties = (object: any): Set<[object, string]> => {
  const properties = new Set<[object, string]>();

  do {
    for (const key of Reflect.ownKeys(object)) {
      properties.add([object, key as string]);
    }
  } while ((object = Reflect.getPrototypeOf(object)) && object !== Object.prototype);

  return properties;
};

export function autoBind<SelfType extends Record<string, any>>(
  self: SelfType,
  { include, exclude }: Options = {},
): SelfType {
  const filter = (key: string) => {
    const match = (pattern: string | RegExp) =>
      typeof pattern === "string" ? key === pattern : pattern.test(key);

    if (include) {
      return include.some(match);
    }

    if (exclude) {
      return !exclude.some(match);
    }

    return true;
  };

  for (const [object, key] of getAllProperties(self.constructor.prototype)) {
    if (key === "constructor" || !filter(key)) {
      continue;
    }

    const descriptor = Reflect.getOwnPropertyDescriptor(object, key);
    if (descriptor && typeof descriptor.value === "function") {
      (self as Record<string, any>)[key] = self[key].bind(self);
    }
  }

  return self;
}
