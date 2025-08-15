This script copies cc and et name, id, rank to expense top level.

This later will be used to improve sorting performance.

Please update the input.json file with the appropriate env, orgIds and other variables. After running the script, you can run it again with verifyResults true to check that there are no expenses that weren't processed.

By default, the environment (env) is set to "stage". If you specify an empty array for orgIds, the script will process all organizations.
