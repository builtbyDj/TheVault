export function existsSync() { return false; } export function readFileSync() { throw new Error('No file system in the browser'); }
export function writeFileSync() { throw new Error('No file system in the browser'); } export function unlinkSync() {}
export function execFileSync() { throw new Error('Not available in the browser'); } export function tmpdir() { return '/tmp'; }
export class DatabaseSync { constructor() { throw new Error('Use sql.js in the browser'); } }
export function join(...a) { return a.join('/'); } export function dirname(p) { return p; } export function resolve(...a) { return a.join('/'); } export const sep = '/';
export default { existsSync, readFileSync, writeFileSync, unlinkSync, execFileSync, tmpdir, join, dirname, resolve, sep, DatabaseSync };
