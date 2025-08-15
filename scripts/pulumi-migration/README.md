Pulumi Automation Scripts
This repo includes two TypeScript scripts for working with Pulumi projects:

cross-stack-arn-check.ts – Scans Pulumi stacks for cross-stack ARN references.

pulumi-stack-cleanup.ts – Backs up, unprotects, destroys, and removes specified Pulumi stacks.

📁 Input Configuration
Both scripts rely on an input/input.json file. Each has its own required format.

🔍 Script 1: Cross-Stack ARN Checker
📄 File: cross-stack-arn-check.ts
🧾 Purpose
Scans Pulumi stacks for any shared arn:\* values, helping identify unintended cross-stack resource references.

✅ Input Example (input/input.json)
{
"baseDir": "/Users/{user}/core/pulumi",
"pulumiPathTemplate": "{service}",
"outputFile": "stack-arn-references.csv",
"excludedServices": ["tools", "reporter"],
"excludedArns": [
]
}
▶️ Run
pnpm run build:check-arns
pnpm run start:check-arns
Results are saved in the specified outputFile.

🧹 Script 2: Stack Cleanup & Destruction
📄 File: pulumi-stack-cleanup.ts
🧾 Purpose
Safely exports and backs up a stack’s state, unprotects resources, destroys them (if enabled), and deletes the stack.

✅ Input Example (input/input.json)
{
"baseDir": "/Users/{user}/core/pulumi",
"pulumiPathTemplate": "{service}",
"backupDir": "./pulumi_stack_backups",
"stackName": "mongo",
"backupPrefix": "core-prod-dev",
"deleteResources": true,
"services": ["mongo", "billing"]
}
▶️ Run
pnpm run build:cleanup
pnpm run start:cleanup
Backups are saved to backupDir with a naming convention like:
core-prod-dev-mongo-mongo.json

📝 Notes
Make sure you’re authenticated with Pulumi (pulumi login) and your cloud provider (e.g., aws configure) before running.

Logs are handled via @scripts/file-logger. You can modify or disable it as needed.
