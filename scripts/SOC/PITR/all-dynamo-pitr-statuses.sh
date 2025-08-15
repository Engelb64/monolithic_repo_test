#!/bin/bash

#list DynamoDB tables
tables=$(aws dynamodb list-tables --output json | jq -r '.TableNames[]')

#loop through each table
for table in $tables; do
    # output table name and PITR description for each table
    echo "$table" >> backup-evidence.txt
    aws dynamodb describe-continuous-backups --table-name $table --output json | jq -r '.ContinuousBackupsDescription.PointInTimeRecoveryDescription' >> backup-evidence.txt
done