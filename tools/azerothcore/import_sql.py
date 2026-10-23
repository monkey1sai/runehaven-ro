"""Bounded, offline importer for the hash-locked AzerothCore SQL export.

This parses data, never executes SQL. The export is not an attestation of a
client DBC build or of database overlays applied by a running server.
"""
import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import stat
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
MAX_STATEMENT = 2 * 1024 * 1024
MAX_ROWS = 200000
REFERENCE_FIELDS = ('DurationIndex', 'CastingTimeIndex', 'RangeIndex', 'Category',
                    'StartRecoveryCategory', 'SpellDifficultyID',
                    'EffectRadiusIndex_1', 'EffectRadiusIndex_2', 'EffectRadiusIndex_3',
                    'EffectTriggerSpell_1', 'EffectTriggerSpell_2', 'EffectTriggerSpell_3')
NUMBER = re.compile(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\Z')
HEADER = re.compile(r'INSERT\s+(?:IGNORE\s+)?INTO\s*`([^`]+)`\s*(\([^;]*?\))?\s*VALUES\s*', re.I)
TOKEN = re.compile(r'\s*("(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|[(),]|[^\s(),]+)', re.S)


def canonical_bytes(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode('utf-8')


def statements(stream, maximum):
    """Split only unquoted semicolons; retain multiline MySQL strings."""
    reader = io.TextIOWrapper(stream, encoding='utf-8', errors='strict', newline='')
    buffer, quote, escape = [], None, False
    try:
        while chunk := reader.read(65536):
            for char in chunk:
                buffer.append(char)
                if len(buffer) > maximum:
                    raise ValueError('statement exceeds bound')
                if escape:
                    escape = False
                elif quote and char == '\\':
                    escape = True
                elif quote and char == quote:
                    quote = None
                elif not quote and char in ('"', "'", '`'):
                    quote = char
                elif not quote and char == ';':
                    yield ''.join(buffer).strip()
                    buffer.clear()
        if ''.join(buffer).strip() or quote:
            raise ValueError('unterminated SQL statement')
    finally:
        reader.detach()


def scalar(token):
    if token[:1] in ('"', "'"):
        escapes = {'0': '\0', 'b': '\b', 'n': '\n', 'r': '\r', 't': '\t', 'Z': '\x1a'}
        return re.sub(r'\\(.)', lambda m: escapes.get(m[1], m[1]), token[1:-1], flags=re.S)
    if not NUMBER.fullmatch(token):
        raise ValueError('unsupported SQL scalar')
    value = float(token) if any(c in token for c in '.eE') or token == '-0' else int(token)
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError('non-finite number')
    return value


def parse_sql(stream, table, columns, ignored_ddl=(), max_statement=MAX_STATEMENT):
    seen = set()
    if not columns or len(set(columns)) != len(columns) or columns[0] != 'ID':
        raise ValueError('invalid locked schema')
    for statement in statements(stream, max_statement):
        if hashlib.sha256(statement.encode()).hexdigest() in ignored_ddl:
            continue
        match = HEADER.match(statement)
        if not match or match[1] != table:
            raise ValueError('unknown SQL syntax or table: ' + statement[:80])
        names = columns
        if match[2]:
            raw = match[2][1:-1]
            if not re.fullmatch(r'\s*`[^`]+`\s*(?:,\s*`[^`]+`\s*)*', raw):
                raise ValueError('invalid named schema')
            names = re.findall(r'`([^`]+)`', raw)
            if names != columns:
                raise ValueError('named schema differs from lock')
        text = statement[match.end():-1]
        tokens, pos = [], 0
        for token in TOKEN.finditer(text):
            if text[pos:token.start()].strip():
                raise ValueError('unparsed SQL')
            tokens.append(token[1])
            pos = token.end()
        if text[pos:].strip():
            raise ValueError('unparsed SQL suffix')
        if not tokens:
            raise ValueError('empty INSERT values')
        index = 0
        while index < len(tokens):
            if tokens[index] != '(':
                raise ValueError('expected row')
            index += 1
            values = []
            for offset in range(len(names)):
                if index >= len(tokens) or tokens[index] in ('(', ')', ','):
                    raise ValueError('missing scalar')
                values.append(scalar(tokens[index]))
                index += 1
                expected = ')' if offset == len(names) - 1 else ','
                if index >= len(tokens) or tokens[index] != expected:
                    raise ValueError('field count differs from schema')
                index += 1
            row = dict(zip(names, values))
            identifier = row['ID']
            if not isinstance(identifier, int) or identifier < 0 or identifier in seen:
                raise ValueError('invalid or duplicate row ID')
            seen.add(identifier)
            if len(seen) > MAX_ROWS:
                raise ValueError('row count exceeds bound')
            yield row
            if index < len(tokens):
                if tokens[index] != ',':
                    raise ValueError('unknown row suffix')
                index += 1
                if index == len(tokens):
                    raise ValueError('trailing row comma')


def validate_references(tables, spell_ids=None):
    spell_ids = spell_ids if spell_ids is not None else set(tables.get('spell_dbc', {}))
    refs = {'DurationIndex': 'spellduration_dbc', 'CastingTimeIndex': 'spellcasttimes_dbc',
            'RangeIndex': 'spellrange_dbc', 'Category': 'spellcategory_dbc',
            'StartRecoveryCategory': 'spellcategory_dbc', 'SpellDifficultyID': 'spelldifficulty_dbc'}
    for row in tables.get('spell_dbc', {}).values():
        if any(field not in row or not isinstance(row[field], int) for field in REFERENCE_FIELDS):
            raise ValueError('missing or non-integral required reference field')
        for field, target in refs.items():
            value = row[field]
            if value != 0 and str(value) not in tables.get(target, {}):
                raise ValueError(f'missing reference {field}={value}')
        for field, value in row.items():
            if field.startswith('EffectRadiusIndex_') and value != 0 and str(value) not in tables.get('spellradius_dbc', {}):
                raise ValueError('missing radius reference')
            if field.startswith('EffectTriggerSpell_') and value != 0 and str(value) not in spell_ids:
                raise ValueError('missing trigger spell reference')
    for row in tables.get('spelldifficulty_dbc', {}).values():
        for field, value in row.items():
            if field.startswith('DifficultySpellID_') and value > 0 and str(value) not in spell_ids:
                raise ValueError(f'missing difficulty spell reference {row["ID"]}:{field}={value}')


def file_hash(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def build(archive, lock):
    required_tables = {'spell_dbc', 'spellduration_dbc', 'spellcasttimes_dbc', 'spellrange_dbc',
                       'spellcategory_dbc', 'spellradius_dbc', 'spelldifficulty_dbc'}
    if set(lock['members']) != required_tables:
        raise ValueError('missing or unexpected locked table')
    if archive.stat().st_size != lock['archiveBytes'] or file_hash(archive) != lock['archiveSha256']:
        raise ValueError('archive bytes/hash differs from lock')
    tables, source_members, spell_ids = {}, {}, set()
    with zipfile.ZipFile(archive) as zipped:
        infos = zipped.infolist()
        if len(infos) != lock['entryCount'] or sum(i.file_size for i in infos) != lock['expandedBytes']:
            raise ValueError('ZIP count/expanded bytes differs from lock')
        names = set()
        for info in infos:
            path = PurePosixPath(info.filename)
            if (info.filename in names or path.is_absolute() or '..' in path.parts or '\\' in info.filename
                    or ':' in info.filename or stat.S_ISLNK(info.external_attr >> 16) or info.flag_bits & 1):
                raise ValueError('unsafe ZIP member')
            names.add(info.filename)
        for table, member in lock['members'].items():
            info = zipped.getinfo(member['path'])
            if info.file_size != member['bytes']:
                raise ValueError('member byte count differs')
            # Complete reads verify zipfile CRC before parsing or output replacement.
            with zipped.open(info) as stream:
                digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            if digest != member['sha256']:
                raise ValueError('member hash differs')
            columns = member['columns']
            rows = {}
            with zipped.open(info) as stream:
                for row in parse_sql(stream, table, columns, member['ignoredDdlSha256']):
                    identifier = str(row['ID'])
                    if table == 'spell_dbc':
                        spell_ids.add(identifier)
                        if row['ID'] not in lock['selectedIds']:
                            continue
                    # Keep numeric columns, and only explicitly named enUS spell name/rank.
                    rows[identifier] = {key: value for key, value in row.items()
                                        if isinstance(value, (int, float)) or
                                        (table == 'spell_dbc' and key in ('Name_Lang_enUS', 'NameSubtext_Lang_enUS'))}
            if table == 'spell_dbc' and set(rows) != {str(i) for i in lock['selectedIds']}:
                raise ValueError('selected spell ID missing')
            tables[table] = rows
            source_members[table] = {'path': member['path'], 'sha256': digest,
                                     'schemaSha256': hashlib.sha256(canonical_bytes(columns)).hexdigest()}
    difficulty_ids = {str(row['SpellDifficultyID']) for row in tables.get('spell_dbc', {}).values()
                      if row.get('SpellDifficultyID', 0) != 0}
    tables['spelldifficulty_dbc'] = {key: row for key, row in tables.get('spelldifficulty_dbc', {}).items()
                                   if key in difficulty_ids}
    validate_references(tables, spell_ids)
    document = {'schemaVersion': 1, 'sourceKind': 'AC_SQL_EXPORT', 'build': 12340,
                'buildAttestation': 'unattested', 'selectedIds': lock['selectedIds'],
                'importer': {'version': 'ac-sql-import/1', 'sourceSha256': file_hash(Path(__file__))},
                'rawProjectionVersion': 'numeric-enUS/1', 'effectiveNormalizer': 'not-applied',
                'source': {'archiveSha256': lock['archiveSha256'], 'archiveBytes': lock['archiveBytes'], 'members': source_members},
                'tables': {table: {'columns': [c for c in lock['members'][table]['columns']
                                               if any(c in row for row in rows.values())], 'rows': rows}
                           for table, rows in tables.items()}}
    document['canonicalDigest'] = hashlib.sha256(canonical_bytes(document)).hexdigest()
    return canonical_bytes(document) + b'\n'


def write_output(output, payload, check=False):
    if check:
        if not output.is_file() or output.read_bytes() != payload:
            raise ValueError('generated output drift')
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, prefix='.ac-sql-', delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, output)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, default=ROOT / '.cache/azerothcore-data/dbc_sql_v1/source.zip')
    parser.add_argument('--output', type=Path, default=ROOT / 'src/data/pvp/generated/ac-sql.json')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    try:
        lock = json.loads(Path(__file__).with_name('data-lock.json').read_text(encoding='utf-8'))
        payload = build(args.archive, lock)
        write_output(args.output, payload, args.check)
    except (ValueError, OSError, KeyError, zipfile.BadZipFile, UnicodeError) as error:
        parser.exit(1, f'FAIL: {error}\n')
    print(('CHECK PASS' if args.check else 'GENERATED'), hashlib.sha256(payload).hexdigest(), len(payload))


if __name__ == '__main__':
    main()
