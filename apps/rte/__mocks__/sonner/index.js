// This is needed only for jest since it is still using commonjs
// as such, commonjs patterns are needed here

// eslint-disable-next-line import/no-import-module-exports
import * as sonner from "sonner/dist";

// eslint-disable-next-line no-undef
module.exports = {
  ...sonner,
};
