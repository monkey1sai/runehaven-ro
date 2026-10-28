import {ROOT,toolingPaths} from './policy.mjs';
import {join} from 'node:path';
toolingPaths(join(ROOT,'tools/unreal-mcp/runtime'));
console.log('Unreal MCP runtime versions and full dependency tree digest verified.');
