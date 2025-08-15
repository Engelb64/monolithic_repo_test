#!/bin/bash

# This setting ensures that the script exits if it encounters any error (e.g. you're not logged into aws).
set -e

# Adjust this longer if you are processing a large number of files
SLEEP=20

# S3 bucket containing the ac29 files.
BUCKET="cid-credit-statements"

function usage() {
    cat >&2 <<-EOF
Usage:

    $0 ac29Prefix [ac29Prefix ...]
    cat fileWithPrefixes.txt | $0
    head -n 5 fileWithPrefixes.txt | $0

This script re-processes ac29 files by triggering the S3 event that notifies acxscraper.
It accepts one or more ac29 file prefix strings as parameters, and/or via stdin.

When reading from stdin, it expects the prefixes to be separated by whitespace (any space
should work but newlines are likely to be the most common separatpr).

In order to avoid overwhelming the system, there is a delay of $SLEEP seconds between each
file. You should also avoid processing more than about 50 files at a time without larger delays.

The accepted string format will look something like:

    {cardProgramID}.{cardProgramID}.AC200029.{MMDDYYYY}

    yes, the card program id is repeated twice

EOF
    exit 1
}

if [[ $1 == "-h" || $1 == "--help" ]]; then
    usage
fi

if [ -t 0 ]; then
    LINES=
else
    LINES=$(cat /dev/stdin)
fi

PROCESSED=0

for PREFIX in "$@" $LINES; do
    if [[ $PROCESSED -gt 0 ]]; then
        COUNTER="$SLEEP"
        for ((i=$SLEEP;i>0;i--)); do
            echo -n -e "\rsleeping ${i}s "
            sleep 1
        done
        echo -n -e "\r              \r"
    fi

    echo "processing: $PREFIX"
    PROCESSED=$(($PROCESSED+1))

    if [[ ! $PREFIX == *".AC00029."* ]]; then
        echo "  Skipping malformed prefix string"
        continue
    fi

    if [[ $PREFIX == "ac29/"* ]]; then
        PREFIX="${PREFIX#ac29/}"
    fi

    KEYS=$(aws --output json s3api list-objects --bucket "$BUCKET" --prefix "ac29/$PREFIX" | jq -r '.Contents[] | .Key' | sort | uniq)

    for KEY in $KEYS; do
        echo "  key: $KEY"

        # acxscraper didn't used to respond to COPY events, so we had to download and re-upload each
        # file. This code is left here commented out in case you need to force a different event.
        # Use of `set -e` above ensures that any error will stop the script, but let's still be careful never to upload bad data
        # TEMP=$(mktemp -t "redrive_ac29")
        # aws s3 cp "s3://$BUCKET/$KEY" "$TEMP" && aws s3 cp "$TEMP" "s3://$BUCKET/$KEY" && rm "$TEMP"

        aws s3 cp  --metadata-directive=REPLACE "s3://$BUCKET/$KEY" "s3://$BUCKET/$KEY"
    done
done

if [[ $PROCESSED -lt 1 ]]; then
    usage
fi

echo "Processed $PROCESSED ac29 prefix requests"
