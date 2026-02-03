# Dev Setup Guide for Development (for Amex Laptops)

This document provides the step-by-step setup instructions to prepare a **MacOS Sequoia** Amex laptop for development and maintenance of the `core` project.

The setup configures a full development environment capable of running the FE for local development.

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Install VS Code Studio](#install-vs-code-studio)
4. [Terminal Configuration](#terminal-configuration)
5. [Core System Installations](#core-system-installations)
6. [SSH Setup](#ssh-setup)
7. [Developer Tools Installation](#developer-tools-installation)
8. [Setup NVM](#setup-nvm)
9. [Setup AWS profiles _core_ and _sandbox_](#setup-aws-profiles-core-and-sandbox)
10. [Account Configuration](#account-configuration)
11. [Project Setup](#project-setup)
12. [Running the RTE FE Project](#running-the-rte-fe-project)
13. [Deploying the RTE FE Project](#deploying-the-rte-fe-project)
14. [Deploying BE on stage slot](#deploying-be-on-stage-slot)
15. [Running local unit tests](#running-local-unit-tests)
16. [Appendix](#appendix)
17. [Final Notes](#final-notes)

---

## Overview

The project is within a monorepo that includes:

- **Backend:** Node.js microservices written in TypeScript, deployed to AWS using Pulumi.
- **Frontend:** React project managed with Vite and integrated with SST for local AWS emulation. The FE project is under folder `apps/rte`, where RTE stands for RealTime Expense
- **Infrastructure:** Managed with **Pulumi**.
- **Secrets Management:** Powered by **Doppler**.
- **Build and task management:** Using **Turborepo** and **pnpm**.
- **Additional scripts:** Inside the `scripts` folder, there are several useful scripts to provide additional features.

---

## Prerequisites

Ensure the following assumptions are true before starting:

- The default shell is `zsh`.
- `git` client version 2 or higher is already installed.
- `curl`, `ssh-keygen`, `ssh-add` and `pbcopy` are already installed.
- You have access to:
  - A personal/work github account that will be used for this project. This account must have been already added to the "Cloud" team for organization "Center". This [account](https://github.com/settings/emails) must also be related with the user's `@aexp.com` email address.
  - A **Doppler account** with access to the `sandbox` project.
  - A **Pulumi account** that has been invited to `center` org (the account must be manually register, using the user's `@aexp.com` email address)
  - A **Vercel account** that has been invited to `center`.
  - Access to the linked resources ([techcare.aexp.com](https://techcare.aexp.com/), [eCP CD Customer Solutions space](https://enterprise-confluence.aexp.com/confluence/spaces/ECCS/pages/225159147/CI+CD+Tools), [CID Cloud](https://centerid.atlassian.net/wiki/spaces/tsidcloud/overview?homepageId=13631499) )
  - The permission for **"Make me admin"** on **Self Service** app has already been requested and approved on IIQ (either [temporary](https://techcare.aexp.com/amexsearch/Make%20Me%20Admin/knowledgearticle/KB1033783) or [extended temporary](https://techcare.aexp.com/amexsearch/Make%20Me%20Admin/knowledgearticle/KB1034889))
  - The entitlement `GG-ADS-AXP-TechBasic` has been granted (this is needed to access github site without a Read-Only restriction).

If you are missing Pulumi or Vercel organization access, or your github account is not yet added to "Cloud" team, please request an invite from a team member.

---

## Install VS Code Studio

> [!NOTE]
> We recommend using [Visual Studio Code](https://code.visualstudio.com/). You may use other Amex-approved IDEs but they aren't primarily supported by Center.

Open **Self Service** app and install VS Studio Code from there.
<br/>![Install VS Studio](./images/self-service-visual-studio.png)

#### Recommended Extensions

The first time you open a Center repository with **vscode**, it will prompt you to
install the recommended extensions. If you've already dismissed the prompt
without installing them, you can show them in the extension tab by pressing
`⌘⇧P` and invoking the command for `Extensions: Show Recommended Extensions`.

## Terminal Configuration

### Setup Proxy

Open your `~/.zshrc` file with any editor.
Add the **proxy shell functions** specified [here](aws-sso.md#aws-authenticated-proxy) (expand to show and copy the proxy shell functions inside `.zshrc` file)

### 2. Define utility aliases and AWS SSO login helpers

Add the following helper aliases and functions into `~/.zshrc`:

```bash
# ---- AWS SSO Aliases ----
function aws_use_env_vars() {
    aws_use_profile
    local profile="${1:-core}"
    local cred_vars=$(aws configure export-credentials --profile $profile --format env)
    if [[ -z $? ]]; then
        echo "No AWS credentials found for profile $profile" >&2
        return 1
    fi
    eval "$cred_vars"
    unset AWS_SDK_LOAD_CONFIG
    unset AWS_PROFILE
}

function aws_use_profile() {
    unset AWS_ACCESS_KEY_ID
    unset AWS_SECRET_ACCESS_KEY
    unset AWS_SESSION_TOKEN
    unset AWS_REGION
    unset AWS_CREDENTIAL_EXPIRATION
    export AWS_PROFILE=${1:-core}
    export AWS_SDK_LOAD_CONFIG=1
}

export aws_use_env_vars
export aws_use_profile

alias aws_core="proxy_full && aws sso login && aws_use_profile core"
alias aws_sandbox="proxy_full && aws sso login && aws_use_env_vars sandbox"

# ---- Doppler Environment Variables ----
export DOPPLER_PROJECT=core
export DOPPLER_CONFIG=sandbox

# ---- This is to take advantage of the proxy_icon and display it ---
PROMPT='${PROXY_ICON:+$PROXY_ICON }'"$PROMPT"

# ---- Needed for SST deploy to work as expected
export SST_TELEMETRY_DISABLED=1
```

Save the file, and execute the following command to reload:

```bash
exec zsh
```

---

## Core System Installations

### 1. Install Xcode Command Line Tools

XCode select can be installed either from the console or from **Self-Service** app.

- From **Self-Service** app:
  <br/>![Install XCode](./images/self-service-xcode.png)

- From Console:

```bash
xcode-select --install
```

In order to finish XCode's install process,admin's user permissions will be required. Within the Amex Machine, this is achieved by enabling **"Make me admin"** feature from Self-Service.

<br/>![Click Authorize button](./images/self-service-make-me-admin.png)

And then provide your credentials when the system requests for them.

---

### 2. Install Homebrew

Install homebrew just as described [here](https://enterprise-confluence.aexp.com/confluence/pages/viewpage.action?spaceKey=ECCS&title=Homebrew+-+Pre-requisites+for+Mac+Self-service+users), including the setup for SSH keys.

---

### 3. (Optional) Install Oh My Zsh

Oh My Zsh provides a rich and user-friendly shell experience. Ensure you are using `proxy_full` or `proxy_default` before executing the next command.

```bash
sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"
```

Restart the terminal after installation.

## SSH Setup

### 1. Setup SSH key for GitHub repo

Assuming that the ssh key was already generated when setting up homebrew, the value of the public key can be get like this:

```bash
pbcopy < ~/.ssh/id_ed25519.pub
```

Your public key is now copied to the clipboard.

Go to **GitHub → Settings → [SSH and GPG keys](https://github.com/settings/keys) → New SSH key**. Define a title accordingly (e.g., `Mac Amex` or something like that), set Key type
to "Authentication Key" and paste the clipboard value from the public key into "Key" text area.
<br/>![Add new ssh key in github](./images/github-add-ssh-key.png)

Once the key was added, it must be [authorized](https://docs.github.com/en/enterprise-cloud@latest/authentication/authenticating-with-single-sign-on/authorizing-an-ssh-key-for-use-with-single-sign-on) for use in **touchstone-id** organization. In order to perform this action, within the [**Authentication keys**](https://github.com/settings/keys) list from SSH keys, locate the key that has been recently created, and click into **Configure SSO** button. Locate touchstone-id organization and click into **Authorize** button.
<br/>![Click Authorize button](./images/github-ssh-key-authorize-org.png)

Then click on **Continue** to confirm authorization for this SSH key
<br/>![Credential Authorization confirmation message](./images/github-credential-authorize-confirmation.png)

And finally, after authentication, the following confirmation will be shown:
<br/>![Credential Authorized message](./images/github-credential-authorized.png)

---

### 2. Setup SSH key for Signing

For this step, the same ssh key already generated can be used. Just add it to GitHub under **Settings → [SSH and GPG keys](https://github.com/settings/keys) → [New SSH key](https://github.com/settings/ssh/new)** (define a **title**, ensure to select **Signing key** as key type, and paste the clipboard contents into **Key** field)
<br/>![Add new Signing SSH Key on Github](./images/github-add-ssh-sign-key.png)

Configure Git to use it:

```bash
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
# OPTIONAL: sign all commits by default (removes need for -S)
git config --global commit.gpgsign true
```

Also, ensure you configure other basic configuration for git (replacing the values at the right side accordingly):

```bash
git config --global user.name "Your Name"
git config --global user.email "YOUREMAIL@aexp.com"
```

---

## Developer Tools Installation

> [!IMPORTANT]
> Ensure to enable **"Make me admin"** feature from Self-Service before running any of the commands here.

Proceed to install the following essential packages via Homebrew:

> [!NOTE]
> You may see ITPR errors/warnings when installing files with `brew` but it
> should be safe to ignore these for any applications covered by this document.

```bash
brew install dopplerhq/cli/doppler
brew install prettier
brew install awscli
brew install pulumi/tap/pulumi
brew install nvm
brew install gh
brew install imagemagick
brew install gs
brew install --cask session-manager-plugin
```

> [!TIP]
> Configure your shell to automatically run `nvm use`:
>
> - [nvm provides instructions for bash, zsh, and fish](https://github.com/nvm-sh/nvm?tab=readme-ov-file#calling-nvm-use-automatically-in-a-directory-with-a-nvmrc-file)
> - tools like [direnv](https://direnv.net/) will also work

### Install pnpm

We use `pnpm` to manage our Node packages. _Do not install this with `brew`_,
instead use `npm` to install it globally into the version of Node used by this
repository:

```sh
npm install -g pnpm
```

### Docker install

Install **Docker Desktop** via the **Self Service** app.

After install it, run **Docker.app**, and follow the official instructions to configure the Amex
[docker root certificate authority](https://github.aexp.com/pages/amex-eng/amexway/docs/paved-roads/web/development-environment#root-certificate-authority)

Docker setup is needed to properly [run the local unit tests.](#running-local-unit-tests)

---

## Setup NVM

Open `~/.zshrc` and add:

```bash
# ---- NVM Setup ----
export NVM_DIR="$HOME/.nvm"
[ -s "/opt/homebrew/opt/nvm/nvm.sh" ] && \. "/opt/homebrew/opt/nvm/nvm.sh"  # This loads nvm
[ -s "/opt/homebrew/opt/nvm/etc/bash_completion.d/nvm" ] && \. "/opt/homebrew/opt/nvm/etc/bash_completion.d/nvm"  # This loads nvm bash_completion
```

Then run the following command to reload:

```bash
exec zsh
```

---

## Setup AWS profiles _core_ and _sandbox_

Follow the instructions [here](aws-sso.md#configure-center-aws-sso) to configure the aws profiles. For this setup, the relevant are `core` and `sandbox`. The rest of them are optional, only if needed.

---

## Account Configuration

### 1. Doppler Login

```bash
doppler login
```

> [!NOTE]
> We do not use SSO for Doppler, so you will need to log in with a personal
> account (usually your Center/Amex email address)

---

### 2. Pulumi Login

```bash
pulumi login
pulumi org set-default center
```

To generate a **Pulumi Access Token**:

1. Go to [GetCenter Okta](https://getcenter.okta.com/)
2. Find the Pulumi box, and click it to get logged in.
   <br/>![Okta Pulumi Box](./images/okta-box-pulumi.png)

3. Click your **profile avatar → [Personal Access Tokens](https://app.pulumi.com/user/settings/tokens?filter=active)**
   <br/>![Pulumi Acess token](./images/pulumi-access-token.png)

4. Select **Create Token**, name it, and copy the value. It will be needed on a [further step](#6-create-the-env-file).
   <br/>![Pulumi Create Token](./images/pulumi-create-token.png)

> ⚠️ **Never commit this token** to Git or share it in chat tools.

---

## Project Setup

### 1. [Optional] Create a folder to store the local project

```bash
mkdir ~/Projects
cd ~/Projects
```

---

### 2. Clone the repository

Authenticate with GitHub, using the [interactive login command](https://cli.github.com/manual/gh_auth_login):

```bash
gh auth login
```

And then, clone the repository, and go into the cloned folder:

```bash
git clone https://github.com/touchstone-id/core.git
cd core
```

---

### 3. Fork the Center github repositories

- Our process for creating pull requests will require creating a fork, and making a PR from the fork to the main repo.
- There will be one `main` branch in the repo, all other branch will be done through your personal fork.
- [Further instructions and information on the why and how is available here.](./forking.md)

---

### 4. Install Node.js

Install the Node.js version defined in the repository’s `.nvmrc` file:

```bash
nvm install
```

---

### 5. Install dependencies

```bash
proxy_full  #needed at least the FIRST time, specially for library xlsx-0.x.y.tgz
pnpm install
```

This will install all monorepo packages defined under Turborepo and pnpm workspaces.

---

### 6. Create the `.env` file

Inside the project root, create a file named `.env`:

```bash
SST_STAGE=<YOUR_NAME-LAST_NAME>
PULUMI_STAGE=<YOUR_SLOT>
TSID_ENVIRONMENT=stage
region=us-west-2
AWS_SDK_LOAD_CONFIG=1
PULUMI_ACCESS_TOKEN=<pul-*****************>
```

- _For PULUMI_ACCESS_TOKEN, use the generated token on Pulumi on previous section_
- _For SST_STAGE, use your first name, a dash, and your last name_
- _For PULUMI_STAGE use a value fXX depending on your reserved slot. Check [here](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/13632232/Cloud+Slot+Reservation) for detailed information about the slot reservation_

---

## Remote Caching

> [!WARNING]
> FIXME. This section is still under construction and needs to be updated for
> Amex laptops. Currently, it might not work due proxy not being used on turbo library implementation.

Remote caching can considerably improve rebuild times. This works by sharing
cache across the entire team. If one team member built a package or app, and you
have the same code and haven't yet ran it, Remote Caching can provide the
benefits of the first developer's cache to speed up your build

- Accept invite to Vercel
- Create account (select Hobby)
- Join Center team
- Run at repo root `pnpm turbo:login`
  - Your browser will open, and you will be asked to confirm
- Run at repo root `pnpm turbo:link`
  - Answer `y` to enable Remote Caching
  - Choose `Center` for the scope to associate

## Running the RTE FE Project

To run the project locally, **two** terminal sessions are required.

---

### **Terminal Session 1 — Backend**

1. Navigate to the project root:
   ```bash
   cd ~/Projects/core
   ```
2. Authenticate with AWS Sandbox:
   ```bash
   aws_sandbox
   ```
3. Run the backend development server:

   ```bash
   pnpm run dev
   ```

> [!NOTE]
> If you used previously the same SST_STAGE for a [deployment task](#deploying-the-rte-fe-project), the command will actually produce a warning message like this one:
> `You have previously deployed the stage "YOUR_SST_STAGE" in production. It is recommended that you use a different stage for development.`. If so, just go ahead and answer **yes** (**`y`**) to the question `Are you sure you want to run this stage in dev mode? [y/N]`.

> [!WARNING]
> During startup an error of type `ServiceLimitExceeded` might be shown with a message like this: `Limit exceeded for resource of type 'AWS::CloudFront::ResponseHeadersPolicy'. Reason: Account's Response Headers Policies limit reached. (Service: CloudFront, Status Code: 400`.
> If so, this can be diagnosed and solved using AWS Console. See [here](#troubleshoot-servicelimitexceeded-error) for troubleshoot tips.

This command uses the **SST Node library** to deploy a local debug instance of your AWS AppSync setup, including GraphQL resolvers. Once it finishes successfully, it will keep running (don't close the process); the final output expected is something like this:

```bash
✔  Deployed:
AdminStack
sso-edge-lambda
RTEGatewayStack
RTEGateway: https://rte-gateway-<SST_STAGE>.center.sh/graphql
RTEStack
```

---

### **Terminal Session 2 — Frontend**

1. Navigate to the frontend app:
   ```bash
   cd ~/Projects/core/apps/rte
   ```
2. Authenticate with AWS Sandbox:
   ```bash
   aws_sandbox
   ```
3. Start the Vite development server:
   ```bash
   pnpm run dev
   ```

The frontend will retrieve configuration from **Doppler** and connect to the **SST** local backend environment.

Once both sessions are running, you can access the local app in your browser (see the console output for the URL, but by default it should be **http://localhost:3000/**).

### Next steps:

You can try to get logged in using some of the credentials that can be found on [this page](https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/462880829/Samples+for+creating+testing+data?search_id=c013aa06-58e7-4241-b01a-f06209838718).

**Note:** If there is a specific issue related with CORS and your custom rte-gateway endpoint, it might be due some misconfiguration related with

### Note on CORS Issues

If you encounter an error such as:

```
Access to fetch at 'https://rte-gateway-XYZ.center.sh/graphql?' from origin 'http://localhost:3000' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

This issue may not be caused by the React project configuration itself. In some cases, it can result from **Menlo Security network routing or proxy misconfiguration**.

If you are connected through a corporate SSL-VPN, try switching to a different VPN gateway or location (for example, **Phoenix**, **New York**, or another available region).

<br/>![Cisco Client Phoenix](./images/cisco-client-phoenix.png)

After switching locations, **clear your browser cache** and retry accessing the site from `localhost`.

## Deploying the RTE FE Project

As alternative, instead of running the FE in dev mode, it's possible to deploy the project on AWS, to be served directly from the cloud. This can be done using the same SST stage that was used for dev , or it can be alternatively used a different stage (e.g. some global used stages are `travel`, or `core-stage`, but be careful if you are going to deploy to one of these).

> [!IMPORTANT]
> For Amex computer environments, in order to allow sst deploy process to work accordingly, sst **telemetry** must be **disabled**
> (e.g., using `SST_TELEMETRY_DISABLED=1`, which should have been already in place in current environment if steps described [here](#2-define-utility-aliases-and-aws-sso-login-helpers) were already done). Otherwise, the process will be stuck right after building the admin FE.

To perform the deployment, simply follow these steps:

1. Navigate to the project root:
   ```bash
   cd ~/Projects/core
   ```
2. Authenticate with AWS Sandbox:
   ```bash
   aws_sandbox
   ```
3. Run the deploy command:
   ```bash
   pnpm run deploy
   ```

> [!NOTE]
> If you used previously the same SST_STAGE for a [dev task](#terminal-session-1--backend), the command will actually produce a warning message like this one:
> `You were previously running the stage "YOUR_SST_STAGE" in dev mode. It is recommended that you use a different stage for production.`. If so, just go ahead and answer **yes** (**`y`**) to the question `Are you sure you want to deploy to this stage? (y/N)`.

After successfully deploying, this will make the site available at `https://<SST_STAGE>.center.sh` (replacing the value by the one that was defined for `SST_STAGE` variable). It will actually produce an output like this in the end:

```bash
✔  Deployed:
sso-edge-lambda
AdminStack
RTEUrl: https://<SST_STAGE>-admin.center.sh
RTEGatewayStack
RTEGateway: https://rte-gateway-<SST_STAGE>.center.sh/graphql
RTEStack
RTEUrl: https://<SST_STAGE>.center.sh
```

> [!WARNING]
> Same as dev, while running the deployment process an error of type `ServiceLimitExceeded` might be shown with a message like this: `Limit exceeded for resource of type 'AWS::CloudFront::ResponseHeadersPolicy'. Reason: Account's Response Headers Policies limit reached. (Service: CloudFront, Status Code: 400`.
> If so, this can be diagnosed and solved using AWS Console. See [here](#troubleshoot-servicelimitexceeded-error) for troubleshoot tips.

## Deploying BE on stage slot

Pre-requisites:

- The .env file is already created as specified [here](#5-create-the-env-file). Notice that the value defined on the variable PULUMI_STAGE will be the slot used for the deployment. Any previous version of any resource involved will be overwritten using the version generated on the current local project version.
- The project is already with the code version desired to deploy in the slot.
- The node libraries are already installed (otherwise, ensure to run `pnpm i` on the project's root folder before the second step)

### Steps to deploy on slot

1. Navigate to the sync slot lambdas script folder, and run it:

   ```bash
   cd ~/Projects/core/scripts/sync-slot-lambdas
   aws_core
   pnpm run sync-slot-lambdas
   ```

   This process will synchronize all lambdas from `stable` stage into the slot defined on PULUMI_STAGE variable. See this [doc](../scripts/sync-slot-lambdas/README.md) for more information.

2. Go to the project's root folder and build the specific project(s) that are going to be deployed. The build can be filtered using the project's name (which is on `package.json` file inside the project's subfolder, under `name` attribute). For example, the following command can be used to build [`apps/users` project](../apps/users/package.json):

   ```bash
   cd ~/Projects/core
   pnpm run build --filter=@core/users
   ```

   To include more projects in the same command, just add additional `--filter=<PROJECT_NAME>` parameters.

3. Authenticate with AWS Core (only needed if the last login session has expired; otherwise, this step can be skipped if there is already a non-expired active session):
   ```bash
   aws_core
   ```
4. Start the deployment to the slot for the specific project(s). The command can be filtered using the pulumi project's name (which is on `package.json` file inside the project's subfolder within `pulumi` folder, under `name` attribute). For example, the following command can be used to deploy [`pulumi/users` project](../pulumi/users/package.json):

   ```bash
   pnpm run dev:pulumi --filter=@core/pulumi-users
   ```

Same as before, to include more projects in the same command, just add additional `--filter=<PROJECT_NAME>` parameters.

Once the slot is deployed, if the FE needs to be accessed pointing to a specific slot, then the slot can be added on the URI; for example:

```
http://localhost:3000/f10
```

#### Debugging Failed ARN References When Changing Service Names

In certain cases, you may wish to validate that changes to the references
between your deployed services are updated to match changes you made,
particularly when changing the names of different services. To refresh deployed
services, navigate to the `pulumi/` directory for the service whose name you
changed run the following command:

```sh
doppler run pnpm pulumi refresh
```

This will run the refresh command with the appropriate env variables in context,
which you can then use to see what changes are needed, if any, to refresh pulumi
references to services whose names changed.

---

### Kubernetes Developer Setup

You will need to authenticate with the Kubernetes cluster to run deployments
locally to stage. You can do this by running the following command create a
`~/.kube/config` file that will allow you to interact with the stage cluster:

```sh
aws eks update-kubeconfig --region us-west-2 --name core-k8s-stage
```

See the [pulumi eks-cluster documentation](../pulumi/eks-cluster/README.md) for
additional information, and the [`AMEX_PROXY_IPS`](../packages/pulumi/src/shared/index.ts)
variable for how to add more Amex proxy IPs to the allow-list for `kubectl`.

## Running local unit tests

Some of the unit tests need specific services running in order to properly run (e.g. a local instance of DynamoDB, MongoDB or OpenSearch). So as pre-requisite, a docker-compose instance must be started. In order to do so, follow these steps:

1. Navigate to the project root:
   ```bash
   cd ~/Projects/core
   ```
2. Go to docker/testing folder, stop any previous running instance, and start the docker instance as follows:

```bash
cd docker/testing
docker compose down # this command might take a while the first time is run
docker compose up -d --remove-orphans
```

When it finishes successfully, an output like this will be displayed on the console:

```bash
 ✔ Network testing_center-cloud     Created
 ✔ Container opensearch             Started
 ✔ Container mongodb                Started
 ✔ Container dynamodb               Started
 ✔ Container opensearch-dashboards  Started
```

Then, the environment will meet the requirements for unit tests. The unit tests can be run with the following steps:

3. Navigate again to the project root (or to a specific app subfolder, like `apps/jobs`):
   ```bash
   cd ~/Projects/core # or, for single app go to the particular app project folder, like cd ~/Projects/core/apps/jobs
   ```
4. Execute the test.
   ```bash
   pnpm run test
   ```

## Appendix

### Troubleshoot ServiceLimitExceeded error

If an error message like `Limit exceeded for resource of type 'AWS::CloudFront::ResponseHeadersPolicy'. Reason: Account's Response Headers Policies limit reached` is shown, this is a known issue. At this moment there is a limit of **20** headers policies, and this error will arise whenever the system is trying to create one additional policy for your deployment.

In order to troubleshoot this, use the **Sandbox** Account (`GetCenter-ProdDeveloper` role from account `737151719495`) and get logged into AWS Console:
<br/>![Login with Sandbox Account](./images/aws-sandbox-account.png)

Ensuring that **us-west-2** region is selected, go to **AWS Cloudfront → Policies → [Response headers](https://us-east-1.console.aws.amazon.com/cloudfront/v4/home?region=us-west-2#/policies/responseHeaders)**. And there, locate the "**Custom policies**" section. It will display the current number of policies, which will surely match with the maximum limit allowed (**20**):
<br/>![Custom Policies (20)](./images/aws-custom-policies.png)

At this point, it could be concluded that this is the real cause of the issue.

> [!WARNING]
> Solving this issue would involve to **delete one** or **two** of those policies.
> Be mindful about the consequences of performing this action,
> and confirm with the team before proceed, choosing wisely which one can be safely deleted.
> If you are not sure, then reach the team for help.

---

### Useful Commands

| Task                        | Command           |
| --------------------------- | ----------------- |
| Update all brew packages    | `brew upgrade`    |
| Verify Pulumi configuration | `pulumi whoami`   |
| Test Doppler connection     | `doppler secrets` |
| Check Node version          | `node -v`         |
| Check pnpm version          | `pnpm -v`         |

---

## Final Notes

- Always use **pnpm** for package management in this repository.
- Do **not** commit `.env` or secret files.
- Remember to push the new branches to your own [fork](#3-fork-the-center-github-repositories).
- Ensure your local Node version matches `.nvmrc`.
- For any access or setup issue, contact the Engineering team.

---
