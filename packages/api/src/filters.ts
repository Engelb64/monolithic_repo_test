import _ from "lodash";
import moment from "moment";

export type TPerformFilter = {
  items: any;
  operator: string;
  property: string;
  values: any[];
};

/*
    This function performs the operations
    eq(equal to),
    neq(not equal to),
    gt(greater than),
    lt(less than),
    gte(greater than equal to),
    lte(less than equal to),
    regex(contains regular expression),
    range(is in range)
    contains(contains a substring)

    Parameters
    property => property(field) name of the object on which we are filtering
    values => array of values that we want to use to filter items
    operator => operation that we want to perform for filtering
    items => array of object that we will filter
*/

export const performFilter = ({ property, values, operator, items }: TPerformFilter) => {
  switch (operator) {
    case "eq":
      return items.filter((item) => isEqual(values, item, property));
    case "neq":
      return items.filter((item) => !isEqual(values, item, property));
    case "gt":
      return items.filter((item) => isGreaterThan(values, item, property));
    case "lt":
      return items.filter((item) => isLessThan(values, item, property));
    case "gte":
      return items.filter((item) => isGreaterThanEqual(values, item, property));
    case "lte":
      return items.filter((item) => isLessThanEqual(values, item, property));
    case "regex":
      return items.filter((item) => isRegexMatch(values, item, property));
    case "range":
      return items.filter((item) => isInRange(values, item, property));
    case "contains":
      return items.filter((item) => isSubstring(values, item, property));
    default:
      return items;
  }
};

export const isEqual = function (values: any[], item: any, property: string) {
  // We need to check if this property is actually a path and if it is the top level element may be an array, like
  // flags for example. In this case we should iterate recursively over it's elements until we find the match
  // We will modify path to exclude the array name

  const pathElements = property.split(".");

  if (pathElements.length > 1) {
    const topLevelArrayProperty = pathElements?.[0];
    if (_.isArray(topLevelArrayProperty)) {
      let isEqualVal = false;
      topLevelArrayProperty.forEach((item) => {
        if (isEqual(values, item, property.slice(Math.max(0, property.indexOf(".") + 1)))) {
          isEqualVal = true;
          return;
        }
      });
      if (isEqualVal) {
        return true;
      }
    }
  }

  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // The property is not a multi-level path
  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      // If more than one date is passed check against each
      for (const value of values) {
        const givenDate = safeMomentCreate(value);
        // If givenDate is valid and we find a match, return true
        if (givenDate && itemDate.isSame(givenDate)) {
          return true;
        }
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  // If property is not a date, it will be treated as string
  return _.includes(values, _.toLower(_.get(item, property).toString()));
};

export const isGreaterThan = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      const givenDate = safeMomentCreate(values[0]);
      // If givenDate is valid and we find a match, return true
      if (givenDate && itemDate.isAfter(givenDate)) {
        return true;
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  return _.gt(_.get(item, property), values[0]);
};

export const isLessThan = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      const givenDate = safeMomentCreate(values[0]);
      // If givenDate is valid and we find a match, return true
      if (givenDate && itemDate.isBefore(givenDate)) {
        return true;
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  return _.lt(_.get(item, property), values[0]);
};

export const isGreaterThanEqual = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      const givenDate = safeMomentCreate(values[0]);
      // If givenDate is valid and we find a match, return true
      if (givenDate && itemDate.isSameOrAfter(givenDate)) {
        return true;
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  return _.gte(_.get(item, property), values[0]);
};

export const isLessThanEqual = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      const givenDate = safeMomentCreate(values[0]);
      // If givenDate is valid and we find a match, return true
      if (givenDate && itemDate.isSameOrBefore(givenDate)) {
        return true;
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  return _.lte(_.get(item, property), values[0]);
};

export const isRegexMatch = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  const regex = new RegExp(values[0]);
  return regex.test(_.get(item, property));
};

export const isInRange = function (values: any[], item: any, property: string) {
  // Make sure that property exists and do not ignore if it has property value 0
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  // For range operator two values must be provided
  if (values.length < 2) {
    return false;
  }

  // Check if value is a date and if it is handle it appropriately
  if (safeMomentCreate(values[0])) {
    const itemDate = safeMomentCreate(_.get(item, property));
    if (itemDate) {
      const from = safeMomentCreate(values[0]);
      const to = safeMomentCreate(values[1]);
      // If givenDate is valid and we find a match, return true
      if (from && to && itemDate.isBetween(from, to, null, "[]")) {
        return true;
      }
    }
    // No match found, return false
    return false;
  }

  values = convertToLowerCase(values);
  const itemValue = _.get(item, property);
  return (
    _.inRange(itemValue, values[0], values[1]) || itemValue == values[0] || itemValue == values[1]
  );
};

export const isSubstring = function (values: any[], item: any, property: string) {
  if (_.isNil(_.get(item, property))) {
    return false;
  }

  values = convertToLowerCase(values);
  const propertyValue = _.toLower(_.get(item, property));
  // If more than one values are passed, check against each
  for (const value of values) {
    if (_.includes(propertyValue, value)) {
      return true;
    }
  }
  return false;
};

// returns undefined if it cannot be safely parsed
export const safeMomentCreate = function (input: string): moment.Moment | null {
  let converted: moment.Moment | null = null;

  try {
    converted = moment.utc(input, moment.ISO_8601);
    if (!converted.isValid()) {
      converted = null;
    }
  } catch {
    // ignore
  }

  return converted;
};

export const convertToLowerCase = function (values: any[]) {
  return values.map((v) => _.toLower(v));
};
