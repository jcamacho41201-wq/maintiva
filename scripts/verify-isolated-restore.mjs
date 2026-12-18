import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Fixed offline container only. Never accepts a production connection string.
function query(sql) {
  const result = spawnSync('docker', ['exec', '-i', 'maintiva-rls-release-audit', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('Isolated verification query failed; raw output withheld to protect backup data.');
  return result.stdout;
}
const source = readFileSync(process.argv[2], 'utf8');
const digest = (rows) => createHash('sha256').update([...rows].sort().join('\n')).digest('hex');
let tables = 0;
let records = 0;
for (const match of source.matchAll(/^COPY ("public"\."[^"]+") (\([^\n]+\)) FROM stdin;\n([\s\S]*?)^\\\.\r?$/gm)) {
  const expected = match[3] ? match[3].trimEnd().split('\n') : [];
  const output = query(`COPY ${match[1]} ${match[2]} TO STDOUT;`);
  const actual = output ? output.trimEnd().split('\n') : [];
  if (expected.length !== actual.length || digest(expected) !== digest(actual)) throw new Error(`Backup mismatch: ${match[1]}`);
  console.log(`${match[1]}: ${actual.length} rows, content matches`);
  tables += 1;
  records += actual.length;
}
if (!tables) throw new Error('No public COPY tables found in backup');
query(`DO $$ DECLARE c record; predicate text; present text; bad boolean; BEGIN
  FOR c IN SELECT * FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace LOOP
    SELECT string_agg(format('child.%I = parent.%I', a.attname,b.attname),' AND '),
      string_agg(format('child.%I IS NOT NULL',a.attname),' AND ')
      INTO predicate,present
      FROM unnest(c.conkey,c.confkey) AS k(src,dst)
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.src
      JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=k.dst;
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s child WHERE %s AND NOT EXISTS(SELECT 1 FROM %s parent WHERE %s))',c.conrelid::regclass,present,c.confrelid::regclass,predicate) INTO bad;
    IF bad THEN RAISE EXCEPTION 'Orphaned relationship: %',c.conname; END IF;
  END LOOP;
END $$;`);
console.log(`PASS: ${tables} tables / ${records} rows match backup; all public foreign keys have valid relationships.`);
