import { resolve } from 'node:path';
import { validateProjectFile } from '../core/validate';
import { parseArgs, printResult } from './args';

const { projectPath, mode } = parseArgs(process.argv.slice(2));
const r = validateProjectFile(resolve(projectPath), { mode, studioRoot: process.cwd() });
console.log(`Validación (${mode === 'draft' ? 'borrador' : 'final'}) de ${projectPath}`);
printResult(r);
console.log(r.ok ? '✔ Válido.' : `✖ ${r.errors.length} error(es).${mode === 'final' ? ' Para un borrador interno use --draft.' : ''}`);
process.exit(r.ok ? 0 : 1);
