/* Cross-platform standalone copy step (replaces the old unix-only
   `cp -r` chain in the build script so `next build` + OpenNext also
   work on Windows):
     cp -r .next/static .next/standalone/.next/
     cp -r public    .next/standalone/
*/
import { cpSync, existsSync } from 'node:fs';

if (existsSync('.next/static')) {
  cpSync('.next/static', '.next/standalone/.next/static', { recursive: true });
}
if (existsSync('public')) {
  cpSync('public', '.next/standalone/public', { recursive: true });
}
console.log('standalone assets copied');
