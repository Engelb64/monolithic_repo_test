export type FixMetadata<T extends { metadata?: unknown }> = Omit<T, "metadata"> & {
  metadata?: Record<string, string>;
};
