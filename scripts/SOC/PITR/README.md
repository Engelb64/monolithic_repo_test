# SOC scripts

## Context and Evidence File generation:

Currently, both AWS Console AND AWS CLI provide a way to show what tables are manually backed up, but not tables that are backed up via Point in Time Recovery (PITR). This is a different setting than the manual and advanced backups and not displayed in the table summary. This is also different from `Deletion Protection` as well.

This script uses the AWS CLI command that can only describe one table at a time and iterates through all tables to describe them. It was used to generate the backup-evidence.txt file for our annual SOC compliance, under categories of "Backup Restore" and "Backup Schedule" in StrikeGraph.

### Getting Started

1. No dependencies are required.

2. **Run the Script**: Run as a bash script: bash all-dynamo-pitr-statuses.sh

3. **Results**: Script outputs its results (table name and description of PITR) in backup-evidence.txt. This file is referenced by our `Data Backup Policy Center` document and should be updated to reflect changes if made.

##Future improvements:##

Hopefully one day AWS will provide a console/CLI command to do this in the future, similar to aws dynamodb list-backups for manual backups...
