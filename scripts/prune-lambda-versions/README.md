# AWS Lambda Function Version Pruning Script

This script helps manage AWS Lambda function versions by:

- **Keeping only the latest N versions** (default: 30).
- **Preserving aliased versions** ie. stable, f1, f22 (even if they are old).
- **Deleting unaliased old versions** beyond the latest N.
- **Supporting a `--dry-run` flag** for safe simulation.
- **Logging output to a file or console**.

---

## Installation

1. **Install dependencies**

   ```sh
   pnpm i
   ```

---

## Usage

[!WARNING]
This script **permanently deletes Lambda function versions**.  
**Use `--dry-run` first** to test before running in actual deletion mode.

### **Dry Run (Simulation Mode)**

Simulate the deletions **without actually deleting anything**:

```sh
pnpm run prune --dry-run
```

- Prints what **would be deleted**.
- No actual deletions occur.

### **Actual Deletion Mode**

To **delete old versions** default: `stage`:

```sh
pnpm run prune
```

- **Deletes function versions** older than the latest `30` (unless aliased).
- **Frees storage space**.

### **Log Output to a File**

To **log all output to a file** (`prune-log.txt`):

```sh
pnpm run prune --log=prune-log.txt
```

- Logs **all messages** to `prune-log.txt`.

### **Silent Mode**

To **suppress console output** for serverless CI/CD:

```sh
pnpm run prune --silent
```

- **No console output**.

### **Summarize Output**

To **print only the summary** (total space freed from each function):

```sh
pnpm run prune --summary
```

- **Prints only the summary**.

### **Customize Settings**

#### **Target Specific Environment (`--env`)**

To target `"prod"` instead of `"stage"`:

```sh
pnpm run prune --env=prod
```

#### **Specify Versions to Keep (`--keep`)**

To keep **50** latest versions instead of **30**:

```sh
pnpm run prune --keep=50
```

#### **Specify AWS Region (`--region`)**

To run in **`us-east-1`**:

```sh
pnpm run prune --region=us-east-1
```

#### **Combine Multiple Flags**

```sh
pnpm run prune --env=prod --keep=50 --region=us-east-1 --dry-run --log=output.log --summary
```

- Targets `"prod"` functions.
- Keeps **50** latest versions.
- Runs in **`us-east-1`** AWS region.
- **Simulates** deletion (`--dry-run`).
- **Logs output** to `output.log`.
- **Prints only the summary**.

---

## Example Output

#### **Dry Run Example**

```sh
node dist/index.js --dry-run
```

```
Running Lambda Version Pruning Script
   AWS Region: us-west-2
   Environment Filter: stage
   Versions to Keep: 30
   Dry Run Mode: Enabled (Simulation Only)

Checking function: users-v3-0-stage
  [DRY-RUN] Would delete function version 1 from users-v3-0-stage, freeing 10.48 MB
  [DRY-RUN] Would delete function version 2 from users-v3-0-stage, freeing 20.97 MB
  Skipping version 5 (has alias)

Total space that would be freed: 100.0 MB

Function version pruning simulation completed.
```

**Log file (`prune-log.txt`) contains the same output.**

#### **Actual Deletion Example**

```sh
node dist/index.js
```

```
Running Lambda Version Pruning Script
   AWS Region: us-west-2
   Environment Filter: stage
   Versions to Keep: 30
   Dry Run Mode: Disabled (Actual Deletion)

Checking function: users-DAUpdateRecordByScheduleEvent_stage
  Deleting function version 1 from users-DAUpdateRecordByScheduleEvent_stage, freeing 10.48 MB
  Successfully deleted version 1 from users-DAUpdateRecordByScheduleEvent_stage
  Deleting function version 2 from users-DAUpdateRecordByScheduleEvent_stage, freeing 20.97 MB
  Successfully deleted version 2 from users-DAUpdateRecordByScheduleEvent_stage

Total space freed: 100.0 MB

Function version pruning completed.
```
