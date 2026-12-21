const fs = require('fs');
const core = require('./site/cheatham_core.js');
const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = core.buildCheatham(input);
out.inputs = { raw: input.raw, updated_iso: input.updated_iso, updated_label: input.updated_label };
process.stdout.write(JSON.stringify(out));
