# Configuring and Using AWS SSO

This file provides instructions for how to set up and use the `aws sso` command
line to log into AWS and retrieve your AWS credentials for use by command line
scripts and integration tests.

## AWS Authenticated Proxy

In order to access AWS SSO, you will need to alter the standard Amex proxy
configuration to use it in authenticated mode. [More detailed information about the authenticated proxy is available here](https://enterprise-confluence.aexp.com/confluence/display/PTW/Setup+AWS+CLi).

To set up the proxy, start by add the following function to your `.bashrc` file.
_This function is based on the one from Amex Confluence link above, with
additional checks and cleanup._

> [!TIP]
> If you use `zsh`, remove the "function" wrapper and put this in your [functions directory](https://zsh.sourceforge.io/Doc/Release/Functions.html).

```bash
function proxy_on() {
  USERDOMAIN="ads.aexp.com"
  PROXY_SERVER="proxy.aexp.com"
  PROXY_PORT="8080"

  while true; do
    echo -n "Enter your password: "
    read -s OS_PASSWORD
    echo

    if [[ -z "$OS_PASSWORD" ]]; then
      echo -e "Password cannot be empty. Please try again.\n"
      continue
    fi

    if type dscl &>/dev/null; then
      dscl /Local/Default -authonly "$USER" "$OS_PASSWORD" >/dev/null 2>/dev/null
      if [[ $? -ne 0 ]]; then
        echo -e "Incorrect password. Please try again.\n"
        continue
      fi
    fi

    break

  done

  # This shell version of urlencode avoids a dependency on python or jq
  URLENCODED_PASS=""
  for (( i=0; i<${#OS_PASSWORD}; i++ )); do
    c=${OS_PASSWORD:$i:1}
    case $c in
      [a-zA-Z0-9.~_-])
        URLENCODED_PASS+="$c"
        ;;
      *)
        printf -v URLENCODED_PASS '%s%%%02X' "$URLENCODED_PASS" "'$c"
        ;;
    esac
  done

  export HTTP_PROXY="http://$USER:$URLENCODED_PASS@$PROXY_SERVER:$PROXY_PORT"
  export http_proxy="http://$USER:$URLENCODED_PASS@$PROXY_SERVER:$PROXY_PORT"
  export HTTPS_PROXY=$HTTP_PROXY
  export https_proxy=$HTTP_PROXY

  export NO_PROXY="americanexpress.com,aexp.com,localhost,127.0.0.1,$USERDOMAIN"
  export no_proxy="americanexpress.com,aexp.com,localhost,127.0.0.1,$USERDOMAIN"

  echo "Authenticated Proxy environment variables are now set."
  echo "Please be careful when sharing your screen:"
  echo "Your password is now visible in your environment variables."
}
```

Before running any `aws sso ...` commands, you will need to remember to call `proxy_on`.

## Configure Center AWS SSO

If you are looking for detailed instructions, see [Center's confluence page for configuring AWS](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/910458917/AWS+Access).

In your terminal, type `aws configure sso` and follow the prompts.

- There are additional prompts the first time you run the command:
  - You will be prompted to enter a session name, which will tie the auth
    centrally to all associated profiles.
  - You can name this anything e.g.: `Center`
  - The session name will be used to renew the login session later
  - Enter the start url: `https://centerlabs.awsapps.com/start`
  - Set the region to `us-west-2` (this is where the IAM Identity Center is
    configured)
  - Press enter to leave the default as `[sso:account:access]`
  - A browser will launch and it will ask you to verify the code matches in the
    browser and the terminal
- After this (and on any future runs of the command):
  - Select the AWS account you wish to configure (e.g. `Production`)
  - Select the role you wish to configure (e.g. `prod-developer`)

Run `aws configure sso` as many times as necessary in order to add additional roles.

## Using AWS SSO

Your credentials will
