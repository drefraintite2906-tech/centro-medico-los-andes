import type { Mode } from '../core/validate';

export function parseArgs(argv: string[]): { projectPath: string; mode: Mode } {
  const positional = argv.filter((a) => !a.startsWith('--'));
  const mode: Mode = argv.includes('--draft') ? 'draft' : 'final';
  const projectPath = positional[0];
  if (!projectPath) {
    console.error('Uso: npm run <validate|render> -- projects/<id>/project.json [--draft]');
    process.exit(2);
  }
  return { projectPath, mode };
}

export function printResult(r: { errors: string[]; warnings: string[]; placeholders: string[] }) {
  for (const e of r.errors) console.log(`  ✖ ${e}`);
  for (const w of r.warnings) console.log(`  ⚠ ${w}`);
  if (r.placeholders.length) {
    console.log('  Assets pendientes (marcadores de posición):');
    for (const p of r.placeholders) console.log(`    • ${p}`);
  }
}
