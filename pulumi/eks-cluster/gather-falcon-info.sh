#!/bin/bash

# This version comes from the cybersecurity team
IMAGE_VERSION="7.25.0.17804-1.falcon-linux.Release.US-1"

set -e

if [[ -z $CROWDSTRIKE_FALCON_CLIENT_ID || -z $CROWDSTRIKE_FALCON_SECRET ]]; then
    echo "CROWDSTRIKE_FALCON_CLIENT_ID and CROWDSTRIKE_FALCON_SECRET must be set." >&2
    echo "Please run this script via doppler." >&2
    exit 1
fi

# Download the latest falcon-sensor-pull script
echo "Downloading latest falcon-container-sensor-pull.sh" >&2
curl -sSL -o falcon-container-sensor-pull.sh "https://raw.githubusercontent.com/CrowdStrike/falcon-scripts/main/bash/containers/falcon-container-sensor-pull/falcon-container-sensor-pull.sh"
chmod 700 falcon-container-sensor-pull.sh

echo "Getting pull-token..." >&2
FALCON_IMAGE_PULL_TOKEN=$(./falcon-container-sensor-pull.sh \
    --client-id "$CROWDSTRIKE_FALCON_CLIENT_ID" \
    --client-secret "$CROWDSTRIKE_FALCON_SECRET" \
    --type falcon-sensor \
    --platform x86_64 \
    --version "$IMAGE_VERSION" \
    --get-pull-token
)

echo "Determining image-path..."
FALCON_IMAGE_PATH=$(./falcon-container-sensor-pull.sh \
    --client-id "$CROWDSTRIKE_FALCON_CLIENT_ID" \
    --client-secret "$CROWDSTRIKE_FALCON_SECRET" \
    --type falcon-sensor \
    --platform x86_64 \
    --version "$IMAGE_VERSION" \
    --get-image-path
)

FALCON_IMAGE_REPO=$(echo "$FALCON_IMAGE_PATH" | cut -d: -f1)
FALCON_IMAGE_TAG=$(echo "$FALCON_IMAGE_PATH"| cut -d: -f2-)

echo 
echo "Put this into Doppler:"
echo
echo "CROWDSTRIKE_FALCON_IMAGE_PULL_TOKEN: $FALCON_IMAGE_PULL_TOKEN"
echo 
echo "Put these into ./src/eks.ts:"
echo
echo "const falconImageRepo = \"$FALCON_IMAGE_REPO\""
echo "const falconImageTag = \"$FALCON_IMAGE_TAG\""
echo
# echo "In case there is something odd about the image variables above, here is the full path:"
# echo
# echo "$FALCON_IMAGE_PATH"
# echo