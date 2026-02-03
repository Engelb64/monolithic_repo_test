# Configuring and Using AWS SSO

This file provides instructions for how to set up and use the `aws sso` command
line to log into AWS and retrieve your AWS credentials for use by command line
scripts and integration tests.

## IIQ roles

You can [request AWS access through IIQ](https://iiq.aexp.com/iam/home.jsf):

- `PRC-AXP-AA-E3-AppAdmin-GetCenter-AWS-Prod-ReadOnly`
- `PRC-AXP-AA-E3-AppAdmin-GetCenter-AWS-Prod-Developer`
- `PRC-AXP-AA-E2-AppAdmin-GetCenter-AWS-Staging-PowerUser`

Additionally, you may request temporary access to the following roles an an as-needed basis:

- `PRC-AXP-AA-E3-AppAdmin-GetCenter-AWS-Prod-FullAdmin`
  - Full administrative access to our AWS account (or as much as Amex policy allows)
- `PRC-AXP-AA-E3-AppAdmin-GetCenter-AWS-Prod-DBAdmin`
  - Provides write/admin access to production dynamoDB and MongoDB

## AWS Authenticated Proxy

In order to access AWS SSO, you will need to alter the standard Amex proxy
configuration to use it in authenticated mode. [More detailed information about the authenticated proxy is available here](https://enterprise-confluence.aexp.com/confluence/display/PTW/Setup+AWS+CLi).

To set up the proxy, start by expanding the section below adding the functions to your `.bashrc` or `.zshrc` file:

<details>
<summary><b style="font-size: 110%">Expand to see proxy shell functions:</b></summary>

```bash
# This is based on the python3 version of the script here:
# https://enterprise-confluence.aexp.com/confluence/display/PTW/Setup+AWS+CLi
#
# And on Patrick Watson's bash functions here:
# https://github.aexp.com/pwats1/aexp-dotfiles/blob/master/home/.bashrc-GJF7FRXLRY

PROXY_HOSTNAME=proxy.aexp.com
PROXY_PORT=8080

function proxy_set_url() {
  # These env vars are case-sensitive, and the naming is an unenforced convention, so set all of them.
  export {{http,https,ftp,all}_proxy,{HTTP,HTTPS,FTP,ALL}_PROXY}="$1"

  # Exclude these local and internal domains from the proxy settings
  export {NO_PROXY,no_proxy}="americanexpress.com,aexp.com,localhost,127.0.0.1,docker.internal"

  # Set an env var so we can add an emoji to a prompt or iterm tab
  export PROXY_ICON=$(proxy_icon)
}

# This shell version of urlencode avoids a dependency on python or jq
function url_encode {
  local urlencoded=""
  for (( i=0; i<${#1}; i++ )); do
    c=${1:$i:1}
    case $c in
      [a-zA-Z0-9.~_-])
        urlencoded+="$c"
        ;;
      *)
        printf -v urlencoded '%s%%%02X' "$urlencoded" "'$c"
        ;;
    esac
  done
  echo "$urlencoded"
}

function check_password {
  if type dscl &>/dev/null; then
    dscl /Local/Default -authonly $(whoami) "$1" >/dev/null 2>/dev/null
    return $?
  fi
  return 0
}

function proxy_update_keychain {
  echo "Updating keychain password for '$PROXY_HOSTNAME'" >&2
  local user=$(whoami)
  # Explicitly delete any existing password because the -U flag for "add" does
  # not always work.
  security delete-internet-password \
    -a "$user" \
    -s "$PROXY_HOSTNAME" \
    -P "$PROXY_PORT" \
    >/dev/null 2>/dev/null
  # We could add the `-T ""` option below to force the security prompt, but it
  # defeats the purpose of storing the password in the keychain if it would just
  # prompt the user anyway.
  security add-internet-password -U \
    -a "$user" \
    -s "$PROXY_HOSTNAME" \
    -P "$PROXY_PORT" \
    -l "$PROXY_HOSTNAME ($user)" \
    -w "$1"
  if [[ $? -ne 0 ]]; then
    echo "Could not update keychain entry." >&2
  fi
}

function proxy_get_password {
  # Retrieve proxy password from the keychain
  local password=$(security find-internet-password -a $(whoami) -s "$PROXY_HOSTNAME" -P "$PROXY_PORT" -w)
  if check_password "$password"; then
    echo "Retrieved password from keychain." >&2
    echo "$password"
    return
  fi

  if [[ -z $password ]]; then
    echo "Password for '$PROXY_HOSTNAME' not found in keychain." >&2
  else
    echo "Incorrect password in keychain for '$PROXY_HOSTNAME' in keychain."  >&2
  fi

  while true; do

    echo -n "Enter your password: " >&2
    read -s password
    echo >&2

    if check_password "$password"; then
      proxy_update_keychain "$password"
      echo "$password"
      return
    fi

    echo "Incorrect password. Please try again." >&2

  done
}

function proxy_type() {
  if [[ -z $HTTP_PROXY ]]; then
    echo ""
    return
  fi

  if [[ $HTTP_PROXY == socks://* ]]; then
    echo "socks"
    return
  fi

  if [[ $HTTP_PROXY == "http://${PROXY_HOSTNAME}:${PROXY_PORT}" ]]; then
    echo "amex"
    return
  fi

  local proxy_host=$(echo "${HTTP_PROXY}" | cut -d'/' -f3)
  if [[ $proxy_host == *:*@"${PROXY_HOSTNAME}:${PROXY_PORT}" ]]; then
    echo "amex:authenticated"
    return
  elif [[ $proxy_host == *:*@* ]]; then
    echo "other:authenticated"
    return
  fi

  echo "other"
}

function proxy_icon() {
  case $(proxy_type) in
    amex) echo "🔒" ;;
    amex:authenticated) echo "🔐" ;;
    other*) echo "🌐" ;;
    *) echo "🔓" ;;
  esac
}

function proxy_show() {
  local proxy_type=$(proxy_type)
  if [[ $proxy_type == *:authenticated ]]; then
    echo "Authenticated Proxy in use." >&2
    echo "User = $(echo "${proxy_host}" | cut -d':' -f1)" >&2
    echo "Host = $(echo "${HTTP_PROXY}" | cut -d'/' -f1)//$(echo "${proxy_host}" | cut -d'@' -f2)" >&2
  else
    [[ $HTTP_PROXY == "http://${PROXY_HOSTNAME}:${PROXY_PORT}" ]] && echo -n "Default " >&2
    echo "Proxy = ${HTTP_PROXY}" >&2
  fi
}

function proxy_default() {
    proxy_set_url "http://${PROXY_HOSTNAME}:${PROXY_PORT}"
    echo "Default proxy enabled. Use proxy_full to use Authenticated Proxy." >&2
}

function proxy_socks() {
    proxy_set_url "socks://127.0.0.1:1080"
    echo "SOCKS proxy enabled. Don't forget to connect to bastion_proxy." >&2
}

function proxy_full() {
  # Load or prompt for the password
  local password=$(proxy_get_password)

  # Assemble and set the authenticated proxy url
  proxy_set_url "http://$(whoami):$(url_encode "$password")@$PROXY_HOSTNAME:$PROXY_PORT"

  # Warn the user about accidentally exposing their password
  echo
  echo "Authenticated Proxy enabled. Use proxy_default to return to standard proxy settings."
  echo "⚠️ Your password is now visible in your environment variables."
  echo "⚠️ Please be careful when running untrusted scripts or sharing your screen."
}

# Start with the default proxy settings
proxy_default

# Exporting functions separately instead of in the function declaration allows
# this file to also work with zsh.
export proxy_show
export proxy_default
export proxy_full
```

</details>

This exports three functions that you can run on the command line:

- `proxy_show`: Show info about the current proxy settings without exposing your password
- `proxy_default`: Enable the default proxy
- `proxy_full`: Enable the authenticated proxy

> [!IMPORTANT]
> You will need to remember to call `proxy_full` before running any `aws sso ...` commands
> or running our integration tests.
>
> It's also a good idea to restore `proxy_default` when you are done, so you don't leave
> your password visible in your shell environment variables.

> [!TIP]
> This also exports a `$PROXY_ICON` environment variable that you can put into your
> command-line prompt (e.g. `PS1`) to indicate which proxy is active in that shell.

## Configure Center AWS SSO

> [!TIP]
> If you are looking for detailed instructions, see
> [Center's confluence page for configuring AWS](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/910458917/AWS+Access).

First, make sure your `~/.aws/credentials` file is empty. SSO credentials will
conflict with the older credentials system.

Unfortunately, it's [not yet possible](https://github.com/aws/aws-cli/issues/7835)
to configure SSO sessions with the `aws` command, so start by creating a file at
`~/.aws/config` with the following:

```ini
[sso-session LandingZone]
sso_start_url = https://d-9067668a9c.awsapps.com/start
sso_region = us-east-1
sso_registration_scopes = sso:account:access
```

Next, run the following commands to set up defaults for the default profiles
you will most likely need:

**IMPORTANT: ensure to execute `proxy_full` on terminal instance if you are using Amex Laptop**

```sh
aws configure set 'profile.sandbox.sso_session' 'LandingZone'
aws configure set 'profile.sandbox.sso_region' 'us-east-1'
aws configure set 'profile.sandbox.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.sandbox.sso_account_id' '737151719495'
aws configure set 'profile.sandbox.sso_role_name' 'GetCenter-ProdDeveloper'

aws configure set 'profile.groot-dev.sso_session' 'LandingZone'
aws configure set 'profile.groot-dev.sso_region' 'us-east-1'
aws configure set 'profile.groot-dev.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.groot-dev.sso_account_id' '461017507871'
aws configure set 'profile.groot-dev.sso_role_name' 'GetCenter-ProdDeveloper'

aws configure set 'profile.groot-prod.sso_session' 'LandingZone'
aws configure set 'profile.groot-prod.sso_region' 'us-east-1'
aws configure set 'profile.groot-prod.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.groot-prod.sso_account_id' '066666635659'
aws configure set 'profile.groot-prod.sso_role_name' 'GetCenter-ProdDeveloper'

aws configure set 'profile.core.sso_session' 'LandingZone'
aws configure set 'profile.core.sso_region' 'us-east-1'
aws configure set 'profile.core.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.core.sso_account_id' '563373298995'
aws configure set 'profile.core.sso_role_name' 'GetCenter-ProdDeveloper'

#
# The following permissions are granted temporarily on an as-needed basis:
#

aws configure set 'profile.core-dbadmin.sso_session' 'LandingZone'
aws configure set 'profile.core-dbadmin.sso_region' 'us-east-1'
aws configure set 'profile.core-dbadmin.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.core-dbadmin.sso_account_id' '563373298995'
aws configure set 'profile.core-dbadmin.sso_role_name' 'GetCenter-ProdDBAdmin'

aws configure set 'profile.core-admin.sso_session' 'LandingZone'
aws configure set 'profile.core-admin.sso_region' 'us-east-1'
aws configure set 'profile.core-admin.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.core-admin.sso_account_id' '563373298995'
aws configure set 'profile.core-admin.sso_role_name' 'GetCenter-AdministratorAccess'

aws configure set 'profile.groot-admin.sso_session' 'LandingZone'
aws configure set 'profile.groot-admin.sso_region' 'us-east-1'
aws configure set 'profile.groot-admin.sso_start_url' 'https://d-9067668a9c.awsapps.com/start'
aws configure set 'profile.groot-admin.sso_account_id' '066666635659'
aws configure set 'profile.groot-admin.sso_role_name' 'GetCenter-AdministratorAccess'
```

Additional roles can be added by using similar commands to those above, or by
running `aws configure sso` (don't forget to enable the authenticated proxy)
and answering the prompts to configure the account and role you wish to add.

## Using AWS SSO

Your credentials only last for a few hours. To log in and update your credentials,
simply run the following command to open a browser session and log in:

```sh
AWS_PROFILE=core aws sso login
```

_Use whichever profile you prefer. The generated auth token will be shared across every profile._

Not all tools will reliably auto-detect AWS sso credentials, and will attempt to
authenticate using your empty `~/.aws/credentials` file. Adding the following
variable to your shell environment will solve a lot of problems with scripts
failing to detect your SSO credentials:

```sh
export AWS_SDK_LOAD_CONFIG=1
```

Because we use multiple profiles for `core`, `groot`, and `rte`, you will want
occasionally need to set the `AWS_PROFILE` variable in order to override the
default. E.g. if your default is to log into the prod account for `core` deploy,
you will need to changes this to deploy `rte`:

```sh
AWS_PROFILE=sandbox pnpm run deploy
```
