import { CIDError } from "@core/common";

export const convertErrorToString = (error) => {
  try {
    return JSON.stringify({
      message: error.message || error.name || CIDError.exposeErrorProperties(error),
    });
  } catch (jsonError) {
    console.error("Error converting error to JSON", { jsonError, error });
    return error.toString ? error.toString() : String(error);
  }
};

export const handleError = (res, err) => {
  res
    .status(Number.parseInt(err.statusCode) || Number.parseInt(err.status) || 500)
    .json({ message: err.message || err.name || CIDError.exposeErrorProperties(err) });
};
