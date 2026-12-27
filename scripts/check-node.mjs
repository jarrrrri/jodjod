#!/usr/bin/env node
const major = Number(process.versions.node.split('.')[0]);
if (major < 22) {
  console.error(`Node ${process.versions.node} is too old: this project needs Node 22. Run \`nvm use\` (see .nvmrc).`);
  process.exit(1);
}
process.exit(0);
