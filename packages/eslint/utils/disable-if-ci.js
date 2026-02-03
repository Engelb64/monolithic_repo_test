const isCi = process.env.CI === "true";

const disableIfCi = (value) => (isCi ? "off" : value);

module.exports = disableIfCi;
