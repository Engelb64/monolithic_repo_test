# Accessing MongoDB Atlas

In order to access MongoDB using Compass (which you can get through the Self Service app),
you need connect through a bastion host set up as a SOCKS proxy.

## Prerequisites

- [Install AWS CLI](./dev-setup.md#aws)
- [Set up AWS SSO](./aws-sso.md)
- Install MongoDB Compass via Self Service app
- Install `jq` via homebrew
- SSH key installed to `~/.ssh/bastion-host.pem`
  - Ask in an appropriate slack channel for someone to share the key with you
  - Don't forget to fix permissions: `chmod 600 ~/.ssh/bastion-host.pem`

### bastion-proxy function

Add the following functions to your `.bashrc` or `.zshrc`:

```bash
function bastion_ssh() {
    local start_proxy="$1"
    local proxy_port=1080

    local ssh_key_path=~/.ssh/bastion-host.pem
    if [[ ! -f $ssh_key_path ]]; then
        echo "Please install $ssh_key_path" >&2
        return 1
    fi
    chmod 600 $ssh_key_path

    # Override whatever incorrect value the user might have in their shell
    AWS_REGION="us-west-2"
    AWS_DEFAULT_REGION="us-west-2"

    # Use a global to avoid looking it up more than once
    if [[ -z $BASTION_HOST_INSTANCE_ID ]]; then
        export BASTION_HOST_INSTANCE_ID=$(
            AWS_PROFILE=core aws ec2 describe-instances --output=json \
            --filters Name=tag-key,Values=Name Name=instance-state-name,Values=running 'Name=tag:Name,Values=bastion-host' \
            --query 'Reservations[*].Instances[*].{Instance:InstanceId,Name:Tags[?Key==`Name`]|[0].Value}' \
            | jq -r '.[0][0].Instance'
        )
    fi

    if [[ -z $BASTION_HOST_INSTANCE_ID || $BASTION_HOST_INSTANCE_ID == "null" ]]; then
        echo "Could not find bastion-host instance. Are you logged into AWS and using the authenticated proxy?"
        return 1
    fi

    if [[ -z $start_proxy ]]; then
        ssh -o ProxyCommand="sh -c 'aws ssm start-session --target $BASTION_HOST_INSTANCE_ID --document-name AWS-StartSSHSession --parameters portNumber=22 --region us-west-2 --profile core'" \
            -i $ssh_key_path \
            "ec2-user@$g"
    else
        echo "Starting proxy started on port $proxy_port. Press ctrl-C to exit." >&2
        ssh -o ProxyCommand="sh -c 'aws ssm start-session --target $BASTION_HOST_INSTANCE_ID --document-name AWS-StartSSHSession --parameters portNumber=22 --region us-west-2 --profile core'" \
            -i $ssh_key_path \
            -D $proxy_port -N \
            "ec2-user@$BASTION_HOST_INSTANCE_ID"
    fi
}

function bastion_proxy() {
    bastion_ssh 1
}

export bastion_ssh
export bastion_proxy
```

## Connecting via Compass

- Make sure you're logged in via `aws sso login`.
- Run `scripts/refresh-compass-creds.sh` to refresh your Compass auth credentials.
- Open a terminal window and run the `bastion_proxy` function from above.
  - _This will wait for you to press `ctrl-C` to exit._
  - _SSM also appears to time out and hang up after a few minutes of disuse, but
    will appear as if it is connected until you try to interact with the shell._
- Open `MongoDB Compass` and connect to the desired database.
