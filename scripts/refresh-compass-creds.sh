#!/bin/bash
#
# This script extracts AWS SSO credentials and creates/updates the appropriate favorites in MongoDB Compass
#

# Exit on any subscript failure
set -e

# Check for Compass
COMPASS='/Applications/MongoDB Compass.app/Contents/MacOS/MongoDB Compass'
if [[ ! -x $COMPASS ]]; then
    echo "MongoDB Compass not found at $COMPASS" >&2
    exit 1
fi

# The bastion host lives in the core prod account
ACCOUNT_ID=563373298995

# Make sure the user is logged in
SESSION=$(jq -r -n '[inputs] | map(select(.startUrl == "https://d-9067668a9c.awsapps.com/start")) | map(select((.expiresAt | fromdateiso8601) > (now | floor))) | sort_by(.expiresAt) | reverse | .[0]' ~/.aws/sso/cache/*json)
if [[ -z $SESSION || $SESSION == "null" ]]; then
    if [[ -z $AWS_PROFILE ]]; then
        echo "No valid AWS SSO session found. Please set AWS_PROFILE, or run 'aws sso login'." >&2
        exit 1
    else
        aws sso login
    fi
fi

SESSION=$(jq -r -n '[inputs] | map(select(.startUrl == "https://d-9067668a9c.awsapps.com/start")) | map(select((.expiresAt | fromdateiso8601) > (now | floor))) | sort_by(.expiresAt) | reverse | .[0]' ~/.aws/sso/cache/*json)
if [[ -z $SESSION || $SESSION == "null" ]]; then
    echo "Still no valid AWS SSO session found. Please run 'aws sso login' and check output." >&2
    exit 1
fi

# Now that we've verified login, disable any profile the user might have set in their environment
unset AWS_PROFILE

# Search the list of configured profiles for the name matching the AWS roles we expect
CREDS_DEVELOPER=
CREDS_DB_ADMIN=
echo "Scanning AWS profiles for database credentials..." >&2
for profile in $(aws configure list-profiles); do
    if [[ $(aws configure get "profile.$profile.sso_account_id") != "$ACCOUNT_ID" ]]; then
        continue
    fi

    case $(aws configure get "profile.$profile.sso_role_name") in
        "GetCenter-ProdDeveloper")
            CREDS_DEVELOPER=$(aws configure export-credentials --output=json --profile="$profile" 2>/dev/null)
            ;;
        "GetCenter-ProdDBAdmin")
            CREDS_DB_ADMIN=$(aws configure export-credentials --output=json --profile="$profile" 2>/dev/null)
            ;;
    esac
    # Stop searching if we found both roles
    if [[ ! -z $CREDS_DEVELOPER && ! -z $CREDS_DB_ADMIN ]]; then
        break
    fi
done

if [[ -z $CREDS_DEVELOPER && -z $CREDS_DB_ADMIN ]]; then
    echo "No valid AWS credentials found. Please run 'aws sso login' first." >&2
    exit 1
fi

function disable_updated_profile() {
    local profile_name="$1"
    local profile=$(echo "$MONGO_PROFILES" | jq ".connections[] | select(.favorite.name == \"$profile_name\" or .favorite.name == \"disabled: $profile_name\")")
    
    # No need to disable that which doesn't exist
    if [[ -z $profile ]]; then
        return
    fi

    profile=$(echo "$profile" | jq ".favorite = {name: \"disabled: $profile_name\", color: \"color9\"}")

    if [[ -z $UPDATED_PROFILES ]]; then
        UPDATED_PROFILES="$profile"
    else
        UPDATED_PROFILES="$UPDATED_PROFILES,$profile"
    fi

    echo "Disabling: $profile_name" >&2
}

function add_updated_profile() {
    local role_credentials="$1"
    local mongo_url="$2"
    local profile_name="$3"

    local color=
    case $profile_name in
        "Prod-Federated")
            # Purple
            color=color7
            ;;
        Prod*)
            # Red
            color=color6
            ;;
        Stage*)
            # Yellow
            color=color5
            ;;
        *)
            echo "Unrecognized profile name: $profile_name" >&2
            return 1
            ;;
    esac

    local access_key=$(echo "$role_credentials" | jq -r .AccessKeyId | jq "@uri" -jRr)
    local secret_key=$(echo "$role_credentials" | jq -r .SecretAccessKey | jq "@uri" -jRr)
    local session_token=$(echo "$role_credentials" | jq -r .SessionToken)
    local uri_encoded_token=$(echo "AWS_SESSION_TOKEN:$session_token" | jq "@uri" -jRr)

    local connection_string=
    if [[ $mongo_url == federateddatabase* ]]; then
        connection_string="mongodb://$access_key:$secret_key@$mongo_url/?ssl=true&authSource=%24external&authMechanism=MONGODB-AWS&appName=FederatedDatabaseToS3-prod&authMechanismProperties=$uri_encoded_token&proxyHost=127.0.0.1&proxyPort=1080"
    else
        connection_string="mongodb+srv://$access_key:$secret_key@$mongo_url/Center?retryWrites=true&authMechanism=MONGODB-AWS&authSource=%24external&authMechanismProperties=$uri_encoded_token&proxyHost=127.0.0.1&proxyPort=1080"
    fi

    local profile=$(echo "$MONGO_PROFILES"  | jq ".connections[] | select(.favorite.name == \"$profile_name\" or .favorite.name == \"disabled: $profile_name\")")
    if [[ -z $profile ]]; then
        profile="{\"id\":\"$(uuidgen)\"}"
    fi

    profile=$(echo "$profile" | jq ".connectionOptions = {connectionString: \"$connection_string\"} | .favorite = {name: \"$profile_name\", color: \"$color\"} | .savedConnectionType = \"favorite\"")

    if [[ -z $UPDATED_PROFILES ]]; then
        UPDATED_PROFILES="$profile"
    else
        UPDATED_PROFILES="$UPDATED_PROFILES,$profile"
    fi

    echo "Updating credentials for: $profile_name" >&2
}

# This function is used to refresh the Compass credentials
# Get the existing mongodb connection profiles
TEMP_FILE=$(mktemp)
"$COMPASS" --exportConnections="$TEMP_FILE" >/dev/null
MONGO_PROFILES=$(cat "$TEMP_FILE")
rm -f "$TEMP_FILE"

# Prep the list of profiles to be updated
UPDATED_PROFILES=

if [[ ! -z $CREDS_DEVELOPER ]]; then
    add_updated_profile "$CREDS_DEVELOPER" "stagecluster-pl-0.iyrgc.mongodb.net" "Stage: admin"
    add_updated_profile "$CREDS_DEVELOPER" "prodcluster-pl-0.to0ap.mongodb.net" "Prod: read"
fi

if [[ -z $CREDS_DB_ADMIN ]]; then
    disable_updated_profile "Prod: admin"
    disable_updated_profile "Prod-Federated"
else
    add_updated_profile "$CREDS_DB_ADMIN" "prodcluster-pl-0.to0ap.mongodb.net" "Prod: admin"
    add_updated_profile "$CREDS_DB_ADMIN" "federateddatabasetos3-prod-to0ap.oregon-usa.a.query.mongodb.net" "Prod-Federated"
fi

if [[ -z $UPDATED_PROFILES ]]; then
    echo "No changes to make." >&2
    return 0
fi

echo "Saving updated profiles to MongoDB Compass..." >&2
echo "{ \"type\": \"Compass Connections\", \"version\": { \"\$numberInt\": \"1\" }, \"connections\": [ $UPDATED_PROFILES ] }" \
    | "$COMPASS" --importConnections="/dev/stdin" >/dev/null 2>/dev/null
