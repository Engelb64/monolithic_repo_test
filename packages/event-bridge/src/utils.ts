// NOTE:  v5.5.1 will not build if we use import. It will for 4.x, but then we get
//        package-sync errors. Using the following allows us to stay on the 5.5.1
//        version, while also passing package-sync check.
//
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Binary } = require("bson");

export function decodeID(id) {
  if (!id) return null;

  const buffer = Buffer.from(id.Data, "base64");
  const binaryKey = new Binary(buffer, id.Subtype);
  return binaryKey.toUUID().toString();
}

export function toDate(date: Date | string | number): Date | undefined | null {
  return date ? new Date(date) : date === undefined ? undefined : null;
}
