const _ = require("lodash");
const childProcess = require("child_process");
console.json = (o) => { console.log(JSON.stringify(o, null, 4)); }
const fs = require("fs");
const {newID} = require("common").Utils;

const ARGV_COMMAND = 2;
const ARGV_INPUT_FILE = 3;
const ARGV_CONFIG_FILE = 4;
const ARGV_OUTPUT_FILE = 5;
const COMMANDS = {
    clean,
    inject,
    run,
    view
};
const SCRIPT_FILE_NAME = process.mainModule.filename.slice(process.mainModule.path.length + 1,
    process.mainModule.path.length + 1 + process.mainModule.filename.length - process.mainModule.path.length + 1);

function clean() {
    if (process.argv.length !== 5) {
        console.log();
        console.log("Usage:");
        console.log();
        console.log(`    node ${SCRIPT_FILE_NAME} clean [path to template file] [path to injected file]`);
        console.log();
        process.exit(3);
    }

    const pathToTemplateFile = process.argv[ARGV_INPUT_FILE];
    const pathToInjectedFile = process.argv[ARGV_INPUT_FILE + 1];

    const templateSideFile = JSON.parse(fs.readFileSync(pathToTemplateFile));
    const injectedSideFile = JSON.parse(fs.readFileSync(pathToInjectedFile));
    let cleanedSideFile = _.cloneDeep(injectedSideFile);

    //Iterate through the template file and whenever we find a string replacement macro,
    //find the matching command in the injected file, and replace the injected value with
    //the macro from the template.
    for (let i = 0; i < templateSideFile.tests.length; i++) {
        const test = templateSideFile.tests[i];

        for (j = 0; j < test.commands.length; j++) {
            const originalCommand = test.commands[j];

            const originalValue = originalCommand.value.trim();
            if (originalValue.startsWith("${") && originalValue.endsWith("}")) {

                for (let j = 0; j < cleanedSideFile.tests.length; j++) {

                    const matchingCommand = _.find(cleanedSideFile.tests[j].commands, (command) => {
                        return (originalCommand.id === command.id);
                    });

                    if (matchingCommand) {
                        if (matchingCommand.value === originalValue) {
                            console.log(`Value "${matchingCommand.value}" is the same as "${originalValue}".`);
                        } else {
                            console.log(`Replacing "${matchingCommand.value}" with "${originalValue}".`);
                            matchingCommand.value = originalValue;
                        }

                        break;
                    }
                }
            }
        }
    }

    fs.writeFileSync(pathToInjectedFile, JSON.stringify(cleanedSideFile, null, 4), "utf-8");

    console.log();
    console.log(`NEXT: 1. Copy the contents of "${pathToInjectedFile}" and paste over the contents of "${pathToTemplateFile}".`);
    console.log(`      2. Start a commit for the file "${pathToTemplateFile}".`);
    console.log(`      3. DIFF the contents of "${pathToTemplateFile}" with the version in VCS. Ensure there are no secrets.`);
    console.log(`      4. Push your branch and create a pull request.`);
    console.log(`      5. Have someone else double-check your work.`);
    console.log();
}

function displaySideFileContents(sideFile) {
    console.log(`\nTest File Name: ${sideFile.name} v${sideFile.version}`);

    console.log("\nTests:");
    for (let i = 0; i < sideFile.tests.length; i++) {
        const test = sideFile.tests[i];
        console.log(`    ${test.name}`);
    }

    console.log("\nTest Suites:");
    for (let i = 0; i < sideFile.suites.length; i++) {
        const testSuite = sideFile.suites[i];
        console.log(`    ${testSuite.name}`);
        console.log("        Tests in Suite:")

        for (j = 0; j < testSuite.tests.length; j++) {
            const testID = testSuite.tests[j];

            const test = _.find(sideFile.tests, (test) => {
                return test.id === testID;
            });

            console.log(`            ${test.name}`);
        }
    }
    console.log();
}

function inject() {
    if (process.argv.length !== 6) {
        console.log();
        console.log("Usage:");
        console.log();
        console.log(`    node ${SCRIPT_FILE_NAME} inject [path to template file] [path to config file] [path to output file]`);
        console.log();
        process.exit(3);
    }

    const pathToOutputSideFile = process.argv[ARGV_OUTPUT_FILE];

    const originalSideFile = JSON.parse(fs.readFileSync(process.argv[ARGV_INPUT_FILE]));
    const config = JSON.parse(fs.readFileSync(process.argv[ARGV_CONFIG_FILE]));
    let injectedSideFile = _.cloneDeep(originalSideFile);

    for (let i = 0; i < injectedSideFile.tests.length; i++) {
        const test = injectedSideFile.tests[i];

        for (j = 0; j < test.commands.length; j++) {
            let command = test.commands[j];

            const originalValue = command.value.trim();
            if (originalValue.startsWith("${") && originalValue.endsWith("}")) {

                const variableName = originalValue.slice(2, 2 + originalValue.length - 3);
                if (!config.hasOwnProperty(variableName)) {
                    console.warn(`WARNING: Value "${originalValue}" in test ${test.name}, command ${command.id}`);
                    console.warn(`         is not specified in the config file. This may not be an issue if your`);
                    console.warn("         tests use other macros, such as keystroke macros like ${KEY_ENTER}.");
                    continue;
                }

                command.value = config[variableName];
            }
        }
    }

    fs.writeFileSync(pathToOutputSideFile, JSON.stringify(injectedSideFile, null, 4), "utf-8");

    console.log();
    console.log(`Injected tests saved to ${pathToOutputSideFile}...`);
    console.log();
    console.log(`NEXT: Open "${pathToOutputSideFile}" in Selenium IDE and add, update, and remove tests as appropriate.`);
    console.log("      When you are done, be sure to run this script with the 'clean' command to remove");
    console.log("      any sensitive data that you don't want in the test template.");
    console.log();
}

function run() {

    if (process.argv.length !== 4) {
        console.log();
        console.log("Usage:");
        console.log();
        console.log(`    node ${SCRIPT_FILE_NAME} run [path to injected test file]`);
        console.log();
        console.log(`NOTE:`);
        console.log();
        console.log(`    This command is currently unsupported, but in progress. Please use the 'inject' command to`);
        console.log(`    create a file with injected data, and open and run that file from the Selenium IDE plug-in.`);
        console.log();
        process.exit(3);
    }

    const pathToInjectedSideFile = process.argv[3];

    childProcess.execFileSync("selenium-side-runner", [
        "--output-directory=.",
        pathToInjectedSideFile
    ]);
}

function view() {
    if (process.argv.length !== 4) {
        console.log();
        console.log("Usage:");
        console.log();
        console.log(`    node ${SCRIPT_FILE_NAME} view [path to template file]`);
        console.log();
        process.exit(3);
    }

    const originalSideFile = JSON.parse(fs.readFileSync(process.argv[ARGV_INPUT_FILE]));
    displaySideFileContents(originalSideFile);
}

(async() => {

    if (process.argv.length === 2) {
        console.log();
        console.log("This script injects values from a JSON configuration file a Selenium .side file, which allows");
        console.log("you to keep secrets out of version control, as well as give you some level of dynamic data");
        console.log("functionality for your Selenium test, which is not supported natively.");
        console.log();
        console.log("Usage:");
        console.log();
        console.log(`    node ${SCRIPT_FILE_NAME} [command] [other values]`);
        console.log();
        console.log("    Where [command] must be one of 'clean', 'inject', 'run', or 'view'.");
        console.log();
        process.exit(2);
    }

    let command = process.argv[ARGV_COMMAND];
    if (!Object.keys(COMMANDS).includes(command)) {
        console.log();
        console.log(`'${command}' is not a valid command. Use one of 'clean', 'inject', 'run', or 'view'.`);
        console.log();
        process.exit(2);
    }

    COMMANDS[command.toLowerCase()]();
})();