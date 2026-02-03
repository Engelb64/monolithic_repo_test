// FIXME: Linter issues exposed by refactoring this out of what was originally Mocks.ts. This whole file needs to be refactored and possibly even removed.
/* eslint-disable max-params */
/* eslint-disable unicorn/prefer-string-slice */

import * as _ from "lodash";

/** @deprecated Just replace this whole thing */
export class KeyValueStore {
  data: any = {};

  static instance: KeyValueStore | null = null;

  static getInstance() {
    if (!KeyValueStore.instance) {
      KeyValueStore.instance = new KeyValueStore();
    }

    return KeyValueStore.instance;
  }

  getAllItems(tableName: string, done: any) {
    if (!tableName) {
      return done("Missing tableName.");
    }

    if (!this.data[tableName]) {
      return done(`Table ${tableName} does not exist.`);
    }
    const allData = this.data[tableName];
    const results = [] as any[];
    _.forEach(allData, (item) => {
      results.push(item.value);
    });

    return done(null, results);
  }

  addItem(tableName: string, key: string, value: any, done: any) {
    if (!tableName) {
      return done("Missing tableName.");
    }

    if (!key) {
      return done(new Error("The provided key element does not match the schema"));
    }

    if (!value) {
      return done("Missing value.");
    }

    //If the specified table doesn't exist then create it.
    if (!this.data[tableName]) {
      this.data[tableName] = [];
    }

    this.data[tableName].push({
      key,
      value,
      timeStamp: Date.now(),
    });

    return done();
  }

  updateItem(tableName: string, keyValue: string, fieldName: string, value: any, done: any) {
    const matches = _.filter(this.data[tableName], (item: any) => {
      return item.key === keyValue;
    });

    if (matches) {
      const [item] = matches;
      item[fieldName] = value;

      this.data[tableName].push({
        key: keyValue,
        value: item,
      });
    }

    return done();
  }

  updateItem2(params: any, done: any) {
    // eslint-disable-next-line unicorn/consistent-function-scoping
    const compareKey = (k: any, d: any) => {
      let match = true;
      for (const a in k) {
        const p1 = k[a];
        const p2 = d.value[a];
        if (p1 != p2) match = false;
      }
      return match;
    };

    const getAttributeName = (n: any) => {
      if (n.startsWith("#")) {
        return params.ExpressionAttributeNames[n];
      }

      return n;
    };

    const getAttributeValue = (v: any) => {
      if (v.startsWith(":")) {
        return params.ExpressionAttributeValues[v];
      }

      return v;
    };

    const evaluateExpression = (e: any, m: any) => {
      if (e) {
        const orExpressions = e.split(" or ");
        let orResult = false;
        for (const orExpression of orExpressions) {
          const andExpressions = orExpression.split(" and ");
          let andResult = true;
          for (const andExpression of andExpressions) {
            const parenIndex = andExpression.indexOf("(");
            if (parenIndex > 0) {
              const name = andExpression.slice(0, Math.max(0, parenIndex)).trim();
              const param = getAttributeName(
                andExpression
                  .substring(parenIndex + 1, andExpression.indexOf(")", parenIndex))
                  .trim(),
              );
              switch (name) {
                case "attribute_exists":
                  if (!m[param]) {
                    andResult = false;
                  }
                  break;
                default:
                  andResult = false;
                  break;
              }
              console.log(name, param);
            } else {
              const valueIndex = andExpression.indexOf(":");
              const rhs = getAttributeValue(andExpression.slice(Math.max(0, valueIndex)).trim());
              const parts = andExpression.slice(0, Math.max(0, valueIndex)).trim().split(" ");
              const name = getAttributeName(parts[0]);
              const lhs = m[name];
              switch (parts[1]) {
                case "=":
                  andResult = lhs == rhs;
                  break;
              }
              console.log(rhs, lhs);
            }

            if (!andResult) break;
          }
          if (andResult) {
            orResult = true;
            break;
          }
        }

        return orResult;
      } else {
        return true;
      }
    };

    const data = this.data[params.TableName];
    if (data) {
      const matches = data.filter((d: any) => compareKey(params.Key, d));
      if (matches.length > 0) {
        const [match] = matches;
        //evaluateExpression(params.UpdateExpression);
        evaluateExpression(params.ConditionExpression, match.value);

        const expression = params.UpdateExpression.match(/^(\S+)\s(.*)/).slice(1); //params.UpdateExpression.indexOf("SET");
        if (expression[0] == "SET" || expression[0] == "set") {
          const statements = expression[1].split(",");
          for (const statement of statements) {
            const operands = statement.trim().split("=");
            const lhs = getAttributeName(operands[0].trim());
            const rhs = getAttributeValue(operands[1].trim());
            match.value[lhs] = rhs;
          }
        }
      }
    }

    done?.();
  }

  deleteTable(tableName: string) {
    if (!tableName) {
      throw new Error("Missing tableName.");
    }

    this.data[tableName] = [];
  }

  deleteAllTables() {
    this.data = {};
  }

  getItems(tableName: string, key: string, done: any): void {
    if (!tableName) {
      return done("Missing tableName.");
    }

    if (!key) {
      return done(new Error("The provided key element does not match the schema"));
    }

    if (!this.data[tableName]) {
      return done(`Table ${tableName} does not exist.`);
    }

    //Find the matching items.
    let matches = _.filter(this.data[tableName], (item: any) => {
      return item.key === key;
    });

    //If no matches were found, then return an empty array.
    if (!matches) {
      matches = [];
    }

    //Sort the matches by timestamp in ascending order.
    _.sortBy(matches, [
      (item: any) => {
        return item.timeStamp;
      },
    ]);

    //Return only the values.
    const results: any[] = [];
    _.forEach(matches, (item) => {
      results.push(item.value);
    });

    return done(null, results);
  }
}
