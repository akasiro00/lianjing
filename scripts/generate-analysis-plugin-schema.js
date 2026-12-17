const fs = require('node:fs');
const path = require('node:path');
const {
    createAnalysisPluginV1JsonSchema,
} = require('../dist-electron/common/analysisPluginV1');

const outputPath = path.resolve(
    __dirname,
    '..',
    'docs',
    'analysis-plugins',
    'analysis-plugin-v1.schema.json',
);
const schema = createAnalysisPluginV1JsonSchema();

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(schema, null, 2)}\n`, 'utf8');
console.log(`Generated ${outputPath}`);
