import _ from "lodash";
import * as Winston from "winston";

export type LoggerMethod = (message: string, ...meta: any[]) => void;

export type ILogger = {
  error: LoggerMethod;
  info: LoggerMethod;
  set(params: any, value?: any);
  verbose: LoggerMethod;
  warn: LoggerMethod;
};

// NOTE: every value must be lower case for compare to work
enum AllowedProperties {
  requestid = "requestid", // Do not remove this line, loop below depends on this being first
  requestids = "requestids",
  accountid = "accountid",
  alias = "alias",
  deviceid = "deviceid",
  env = "env",
  instanceid = "instanceid",
  loginid = "loginid",
  userid = "userid",
  orgid = "orgid",
  servicename = "servicename",
  serviceversion = "serviceversion",
  requestmeta = "requestmeta",
}

export class CenterLogger extends Winston.Logger {
  userInfo: any;
  sizeLimitInKB: number = Number(process.env.CLOUDWATCH_MAX_LOG_SIZE_IN_KB ?? "") || 230;

  static getEmptyUserInfo(): any {
    return {
      accountid: "",
      userid: "",
      orgid: "",
      deviceid: "",
      loginid: "",
      requestid: "",
      env: "",
      alias: "",
    };
  }

  reset() {
    this.userInfo = CenterLogger.getEmptyUserInfo();
  }

  set = (...args) => {
    this.setProp(args);
  };

  setProp = (...multiple) => {
    const that = this;
    const [args] = multiple;
    if (args.length >= 3) {
      throw new Error(
        "Set requires either a single object as an argument or 2 arguments as a key | value",
      );
    }

    // https://stackoverflow.com/questions/43804805/check-if-value-exists-in-enum-in-typescript
    const setProperty = (key, v) => {
      const k = key.toLowerCase();
      if (Object.values(AllowedProperties).includes(AllowedProperties[k])) {
        that.userInfo[k] = v;
      }
    };

    // Key/Value set
    if (args.length === 2) {
      if (typeof args[0] !== "string") {
        throw new TypeError("First argument must be string or object");
      }
      setProperty(args[0], args[1]);
      return;
    }

    // Multiple set - attempt to set all
    if (typeof args[0] === "object") {
      for (const p in args[0]) {
        if (args[0].hasOwnProperty(p)) {
          setProperty(p, args[0][p]);
        }
      }
      return;
    }
  };

  flattenObject(flatStats: { key: string; size: number }[], input, parent?) {
    for (const key in input) {
      const keyName = parent ? `${parent}.${key}` : key;
      if (input.hasOwnProperty(key)) {
        /**
         * if we pass a function to the getSizeInBytes method, then JSON.stringify(obj) will return undefined,
         * and the Buffer.from(JSON.stringify(obj)) method will fail with ERR_INVALID_ARG_TYPE
         */
        if (typeof input[key] === "function") {
          _.unset(input, key);
          continue;
        }
        if (typeof input[key] === "object") {
          this.flattenObject(flatStats, input[key], keyName);
        } else {
          // Neither Object nor Array
          flatStats.push({
            key: keyName,
            // Object keys are strings and present in the JSON output quoted and with a colon
            // Array keys are numbers and not present in JSON output, and replaced with a null (4 characters)
            // +1 for the comma between properties
            size: this.getSizeInBytes(input[key]) + (key.length ? key.length + 3 : -4) + 1,
          });
        }
      }
    }
  }

  getSizeInBytes = (obj) => (obj ? Buffer.from(JSON.stringify(obj)).length : 0);

  reduceSize(obj) {
    const limitInBytes = this.sizeLimitInKB * 1024; // 256KB max
    let totalSize = this.getSizeInBytes(obj);

    if (totalSize > limitInBytes) {
      const flatStats: { key: string; size: number }[] = [];
      this.flattenObject(flatStats, obj);
      // delete largest entries first
      const flatKeys = _.sortBy(flatStats, `size`);
      while (totalSize > limitInBytes && flatKeys.length) {
        const lastItem = flatKeys.pop();
        _.unset(obj, lastItem?.key ?? "");
        totalSize -= lastItem?.size ?? 0;
        if (totalSize < limitInBytes) {
          // If we think we are under threshold now, get actual size, because our size estimations may be inaccurate
          totalSize = this.getSizeInBytes(obj);
        }
      }
    }
    return obj;
  }

  // Format the messages
  formatter = (options) => {
    let requestId;
    if (this.userInfo.requestid) {
      requestId = this.userInfo.requestid;
    } else {
      requestId = "UNSET_REQUEST_ID"; // ? enforce request ID ?
    }

    const retObj = {
      logTime: new Date().toISOString(),
      requestid: requestId,
      logLevel: options.level.toUpperCase(),
      logBody: options.message,
      meta: options.meta,
    };

    // inject any requestID's that we have collected
    const requestIDs: string[] = _.get(this.userInfo, AllowedProperties.requestids);
    if (requestIDs && !_.isEmpty(requestIDs)) {
      _.set(retObj, "meta.requestIDs", requestIDs);
    }

    for (const prop in AllowedProperties) {
      // ignore requestid
      if (prop == AllowedProperties.requestid || prop == AllowedProperties.requestids) continue;

      if (this.userInfo.hasOwnProperty(prop) && this.userInfo[prop]) {
        retObj[prop] = this.userInfo[prop];
      }
    }

    retObj.meta = this.reduceSize(retObj.meta);

    return JSON.stringify(retObj);
  };

  constructor(serviceType, serviceVersion, options?: any) {
    super();

    if (options?.sizeLimitInKB && options?.sizeLimitInKB <= this.sizeLimitInKB) {
      this.sizeLimitInKB = options.sizeLimitInKB;
    }

    this.userInfo = CenterLogger.getEmptyUserInfo();

    if (serviceType) {
      this.userInfo.servicename = serviceType;
    }

    if (serviceVersion) {
      this.userInfo.serviceVersion = serviceVersion;
    }

    const level = typeof options === "string" ? options : options?.level;
    const logLevel = level || _.get(process, "env.CID_LOG_LEVEL", "info");

    this.add(Winston.transports.Console, {
      colorize: true,
      silent: false,
      level: logLevel,
      handleExceptions: false,
      timestamp: function () {
        return new Date().toISOString();
      },
      formatter: this.formatter,
    });

    this.level = logLevel;
  }
}
