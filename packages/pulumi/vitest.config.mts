export { defaultConfig as default } from "@core/vitest-config";

// We need to set this here before test files get loaded.
// If it's not set, we'll get an error when trying to
// set awsRegion in `shared/index.ts`
process.env.AWS_DEFAULT_REGION = "fake-region";
