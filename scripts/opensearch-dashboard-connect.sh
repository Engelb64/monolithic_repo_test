#!/bin/bash
#
# This script runs an instance of chrome tied to a SOCKS proxy running through the bastion host.
#
# It uses an entirely separate Chrome profile (MacOS treats it as separate app, so you can
# safely quit it without affecting your normal Chrome instance).
#
# Log into OpenSearch Dashboard using the appropriate credentials for prod or stage, which
# you can find in the application config in Secrets Manager or DynamoDB.
#

case $1 in
  prod)
    ES_ENV="prod"
    ;;
  stage)
    ES_ENV="stage"
    ;;
  *)
    echo "Usage: $0 [prod|stage]"
    exit 1
    ;;
esac

# Confirm the bastion SSH key exists
SSH_KEY_PATH="$HOME/.ssh/bastion-host.pem"
if [[ ! -f $SSH_KEY_PATH ]]; then
    echo "Please install $SSH_KEY_PATH" >&2
    return 1
fi
chmod 600 "$SSH_KEY_PATH"

# This is where Chrome will store the profile info for the proxy session.
# This is "permanent" location so that cookies and localstorage will persist
# across sessions.
PROXY_PROFILE_DIR="${PROXY_PROFILE_DIR:-$HOME/.centerid/chrome-proxy-profile}"

# Use a global to avoid looking it up more than once.
# This variable is shared with other bastion-host connection scripts.
if [[ -z $BASTION_HOST_INSTANCE_ID || $BASTION_HOST_INSTANCE_ID == "null" ]]; then
    export BASTION_HOST_INSTANCE_ID=$(
        aws ec2 describe-instances --output=json \
        --filters Name=tag-key,Values=Name Name=instance-state-name,Values=running 'Name=tag:Name,Values=bastion-host' \
        --query 'Reservations[*].Instances[*].{Instance:InstanceId,Name:Tags[?Key==`Name`]|[0].Value}' \
        --profile core \
        | jq -r '.[0][0].Instance // ""'
    )
fi

if [[ -z $BASTION_HOST_INSTANCE_ID || $BASTION_HOST_INSTANCE_ID == "null" ]]; then
    echo "Could not find bastion-host instance. Are you logged into AWS and using the authenticated proxy?"
    return 1
fi

# Ensure that aws cli runs in JSON mode, no matter what the user might have configured
# (and export it so it's available to sub-shells).
export AWS_DEFAULT_OUTPUT="json"

# Set up for cleaning up subprocesses
PIDS=()
int_handler() {
    # shellcheck disable=SC2068
    for P in ${PIDS[@]}; do
        PNAME=${P%-*}
        PID=${P#*-}
        if ps -p "$PID" >/dev/null 2>/dev/null ; then
            echo "Cleaning up pid '$PNAME': $PID"
            kill -TERM "$PID" >/dev/null 2>&1
            wait "$PID" >/dev/null 2>&1
        fi
    done
    # Restore normal behavior
    trap - INT
}
trap 'int_handler' INT

echo "Starting SOCKS proxy through bastion host instance $BASTION_HOST_INSTANCE_ID"
ssh -o ProxyCommand="sh -c 'aws ssm start-session --target $BASTION_HOST_INSTANCE_ID --document-name AWS-StartSSHSession --parameters portNumber=22 --region us-west-2 --profile core'" \
    -i "$SSH_KEY_PATH" \
    -D "1080" -N \
    "ec2-user@$BASTION_HOST_INSTANCE_ID" &
if [[ $? != 0 ]]; then
    echo "Failed to establish ssh proxy"
    exit 1
fi
PIDS+=( "ssh-$!" )

# Let ssh catch up before opening Chrome
sleep 3

# Note: this doesn't track pids because Chrome will do that for us.
URL_TARGET=https://$(aws opensearch describe-domain --domain-name aws-"$ES_ENV"-elasticsearch --query "DomainStatus.Endpoints.vpc" --output text --profile=core)/_dashboards
echo "Opening chrome for $ES_ENV: $URL_TARGET"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    --user-data-dir="$PROXY_PROFILE_DIR" \
    --proxy-server="socks5://localhost:1080" \
    "$URL_TARGET" &
if [[ $? != 0 ]]; then
    echo "Failed to open chrome"
    exit 1
fi
CHROME_PID="$!"
PIDS+=( "chrome-$!" )

# I think I've fixed the need for control-C but keeping this around just in case it comes back.
# echo
# echo "<====================--------------------====================>"
# echo "You might need to press control-C when you are ready to exit."
# echo "<====================--------------------====================>"
# echo

# Wait until everything is done, and then we can exit!
if ps -p "$CHROME_PID" >/dev/null 2>/dev/null ; then
    wait $CHROME_PID
fi
int_handler

# Restore normal INT handler behavior
trap - INT
