const fs = require('fs');
const core = require('./site/fishing_core.js');
const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = core.build(input);
out.inputs = { raw: input.raw, report: input.report, updated_iso: input.updated_iso, updated_label: input.updated_label };
process.stdout.write(JSON.stringify(out));
