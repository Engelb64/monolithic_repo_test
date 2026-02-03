import { basename } from "path";
import _ from "lodash";

import { fake } from "./index";

function help() {
  console.error(
    // @ts-expect-error this needs to be looked at
    `Usage: ${basename(process.argv[0])} ${basename(
      // @ts-expect-error this needs to be looked at
      process.argv[1],
    )} <commandPath> [--args]`,
  );
  console.error("");
  // TODO: Figure out a way to add args that can be passed into commands that use them
  console.error("NOTE: we don't yet support passing parameters to functions, so");
  console.error("certain functions like `helpers.arrayElements` will throw errors.");
  console.error("");
  console.error("args:");
  console.error(" -h, --help	Print this message");
  console.error("");
  console.error("commandPath is a path to any function available via the `fake` instance, e.g.:");
  console.error("- number.int");
  console.error("- cid.ID");
  console.error("- user.address");
  console.error("- travel.Airline");
  console.error("- travel.spotnana.tripDetailsResponse");
  process.exit(1);
}

function printJson(doc: any) {
  console.log(JSON.stringify(doc, undefined, 2));
  process.exit(0);
}

function main(args: string[]) {
  const wantsHelp =
    _.findIndex(args, (o) => {
      return o == "-h" || o == "--help";
    }) != -1;
  if (wantsHelp) {
    help();
  }

  const [node, script, commandPath] = args;
  if (_.isEmpty(node) || _.isEmpty(script) || _.isEmpty(commandPath)) {
    help();
  }

  const command = _.get(fake, String(commandPath));
  if (!command) {
    console.error(`Unknown commandPath: ${commandPath}`);
    help();
  }

  try {
    // re-seed faker with a random value to override the hard-coded test seed.
    fake.seed();
    // Run the command and print the output
    printJson(command());
  } catch (err) {
    console.log(`ERROR: ${err}`);
  }
}

// Invoked in CLI mode?
if (require.main === module) {
  main(process.argv);
}
