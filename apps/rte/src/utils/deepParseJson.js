export const deepParseJson = (str) => {
  if (typeof str === "string") {
    if (
      new RegExp(/^["].*["]$/g).test(str.trim()) || // RegExp for case when value is json array or '"some text"'
      !Number.isNaN(Number(str))
    ) {
      return str;
    }
    try {
      return deepParseJson(JSON.parse(str));
    } catch {
      return str;
    }
  } else if (Array.isArray(str)) {
    return str.map((val) => deepParseJson(val));
  } else if (typeof str === "object" && str !== null) {
    return Object.keys(str).reduce((obj, key) => {
      obj[key] = deepParseJson(str[key]);
      return obj;
    }, {});
  } else {
    return str;
  }
};
