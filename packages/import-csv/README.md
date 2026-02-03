# @core/import-csv

The main exported function of the package is `startCSVImportToCSVErrorFilePipeline`. It is used to process CSV files for either validation before import or import itself.

To use it one need two streams:

- Readable stream where it will read CSV file from.
- Writable stream where it will output CSV error file to.

Example usage:

```typescript
import { startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";

const csvReadStream = getS3ReadStreamSomehow("yourfile.csv");
const csvErrorFileStream = getS3WriteStreamSomehow("yourfile.errors.csv");

await startCSVImportToCSVErrorFilePipeline(
  csvReadStream,
  csvErrorFileStream,
  async (record) => {
    const errorMessages = await processRecord(record);
    return errorMessages;
  },
  {
    transformHeaders: (headers) => headers.map((header) => header.toLowerCase()),
    // passThroughAllRecords: if true, then the rows that the "processor" function didn't return errors for will be piped to the output stream as well
    passThroughAllRecords: false,
  },
);

async function processRecord(record): Promise<string[]> {
  // if there are no errors then return null or []
  // if there are some errors to be logged to csv error file then return
  // array of strings (error descriptions)
}
```
