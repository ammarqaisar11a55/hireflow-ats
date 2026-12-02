// Structural validation of the OpenAPI contract: parses, checks every $ref resolves
// and every operation has an operationId, tag and responses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const doc = YAML.parse(fs.readFileSync(path.join(here, '..', 'openapi.yaml'), 'utf8'));
const errors = [];
const resolve = (ref) => ref.replace(/^#\//, '').split('/').reduce((o, k) => (o ? o[k] : undefined), doc);
(function walk(node, at) {
  if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${at}[${i}]`));
  if (node && typeof node === 'object') {
    if (typeof node.$ref === 'string' && resolve(node.$ref) === undefined) errors.push(`Unresolved ${node.$ref} at ${at}`);
    for (const [k, v] of Object.entries(node)) walk(v, `${at}.${k}`);
  }
})(doc, '$');
const ids = new Set();
for (const [p, item] of Object.entries(doc.paths ?? {})) {
  for (const [method, op] of Object.entries(item)) {
    if (!['get', 'post', 'patch', 'put', 'delete'].includes(method)) continue;
    if (!op.operationId) errors.push(`${method.toUpperCase()} ${p} has no operationId`);
    if (ids.has(op.operationId)) errors.push(`Duplicate operationId ${op.operationId}`);
    ids.add(op.operationId);
    if (!op.tags?.length) errors.push(`${method.toUpperCase()} ${p} has no tag`);
    if (!op.responses) errors.push(`${method.toUpperCase()} ${p} has no responses`);
  }
}
if (!doc.openapi?.startsWith('3.')) errors.push('Not an OpenAPI 3 document');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`OpenAPI contract OK: ${ids.size} operations, ${Object.keys(doc.components?.schemas ?? {}).length} schemas.`);
