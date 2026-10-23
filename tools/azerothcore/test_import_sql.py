"""Offline SQL import regression tests (stdlib only)."""
import importlib.util
import io
from pathlib import Path
import unittest
import hashlib
import json
import tempfile
import zipfile

MODULE = Path(__file__).with_name('import_sql.py')


class ImportTests(unittest.TestCase):
    def fixture(self, module, archive, name='spell.sql', difficulty=b''):
        columns = ['ID', 'N'] + list(module.REFERENCE_FIELDS)
        sql = ('INSERT INTO `spell_dbc` VALUES (118,-1,' + ','.join(['0'] * len(module.REFERENCE_FIELDS)) + ');').encode()
        members = {'spell_dbc': (name, columns, sql)}
        for table in ['spellduration_dbc', 'spellcasttimes_dbc', 'spellrange_dbc', 'spellcategory_dbc', 'spellradius_dbc', 'spelldifficulty_dbc']:
            members[table] = (table + '.sql', ['ID','DifficultySpellID_1'] if table == 'spelldifficulty_dbc' else ['ID'], difficulty if table == 'spelldifficulty_dbc' else b'')
        with zipfile.ZipFile(archive, 'w') as zipped:
            for path, _, data in members.values():
                zipped.writestr(path, data)
        return {'archiveBytes': archive.stat().st_size,
                'archiveSha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
                'entryCount': len(members), 'expandedBytes': sum(len(x[2]) for x in members.values()),
                'selectedIds': [118], 'members': {table: {'path': path, 'bytes': len(data),
                'sha256': hashlib.sha256(data).hexdigest(), 'columns': cols, 'ignoredDdlSha256': []}
                for table, (path, cols, data) in members.items()}}

    def load(self):
        self.assertTrue(MODULE.exists(), 'offline importer is not implemented')
        spec = importlib.util.spec_from_file_location('import_sql', MODULE)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_rejects_unknown_malformed_duplicates_and_schema(self):
        module = self.load()
        for sql in [b'SELECT 1;', b'INSERT INTO `t` VALUES (1);',
                    b'INSERT INTO `t` VALUES ;',
                    b'INSERT INTO `t` VALUES (1,2),(1,3);',
                    b'INSERT INTO `t` (`X`,`N`) VALUES (1,2);',
                    b'INSERT INTO `t` VALUES (1,unknown);',
                    b'INSERT INTO `t` VALUES (1,2)']:
            with self.subTest(sql=sql), self.assertRaises(ValueError):
                list(module.parse_sql(io.BytesIO(sql), 't', ['ID', 'N']))

    def test_numeric_sentinels_and_bounded_statement(self):
        module = self.load()
        rows = list(module.parse_sql(io.BytesIO(b'INSERT INTO `t` VALUES (1,-0,-1,4294967295);'), 't', ['ID','A','B','C']))
        self.assertEqual(rows[0]['B'], -1)
        self.assertEqual(rows[0]['C'], 4294967295)
        import math
        self.assertEqual(math.copysign(1, rows[0]['A']), -1)
        with self.assertRaises(ValueError):
            list(module.parse_sql(io.BytesIO(b'x' * 100), 't', ['ID'], max_statement=20))

    def test_missing_references_and_deterministic_digest(self):
        module = self.load()
        with self.assertRaises(ValueError):
            module.validate_references({'spell_dbc': {'1': {'ID': 1, 'DurationIndex': 9}}, 'spellduration_dbc': {}})
        row = dict.fromkeys(module.REFERENCE_FIELDS, 0)
        row['ID'] = 1
        for field, value in [('DurationIndex', 999), ('EffectRadiusIndex_1', 999), ('EffectTriggerSpell_1', 999), ('SpellDifficultyID', 999)]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                module.validate_references({'spell_dbc': {'1': dict(row, **{field: value})}})
        with self.assertRaises(ValueError):
            module.validate_references({'spell_dbc': {'1': {}}})
        self.assertEqual(module.canonical_bytes({'b': 1, 'a': 2}), module.canonical_bytes({'a': 2, 'b': 1}))

    def test_archive_validation_and_check_never_overwrite(self):
        module = self.load()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive, output = root / 'data.zip', root / 'out.json'
            def fixture(name='spell.sql'):
                return self.fixture(module, archive, name)
            lock = fixture()
            payload = module.build(archive, lock)
            self.assertEqual(payload, module.build(archive, lock))
            self.assertEqual(json.loads(payload)['tables']['spell_dbc']['rows']['118']['N'], -1)
            module.write_output(output, payload)
            module.write_output(output, payload, True)
            with self.assertRaises(ValueError):
                module.write_output(output, b'drift', True)
            self.assertEqual(output.read_bytes(), payload)
            lock['archiveSha256'] = '0' * 64
            with self.assertRaises(ValueError):
                module.build(archive, lock)
            self.assertEqual(output.read_bytes(), payload)
            lock = fixture('../spell.sql')
            with self.assertRaises(ValueError):
                module.build(archive, lock)
            lock = fixture()
            lock['members']['spell_dbc']['sha256'] = '0' * 64
            with self.assertRaises(ValueError):
                module.build(archive, lock)
            lock = fixture()
            del lock['members']['spellradius_dbc']
            with self.assertRaises(ValueError):
                module.build(archive, lock)

    def test_zip_duplicate_and_symlink_rejected(self):
        module = self.load()
        for kind in ['duplicate', 'symlink']:
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as directory:
                archive = Path(directory) / 'data.zip'
                lock = self.fixture(module, archive)
                import warnings
                with warnings.catch_warnings(), zipfile.ZipFile(archive, 'a') as zipped:
                    warnings.simplefilter('ignore', UserWarning)
                    if kind == 'duplicate':
                        zipped.writestr('spell.sql', b'')
                    else:
                        entry = zipfile.ZipInfo('link')
                        entry.create_system = 3
                        entry.external_attr = 0o120777 << 16
                        zipped.writestr(entry, b'target')
                lock['entryCount'] += 1
                lock['expandedBytes'] += 0 if kind == 'duplicate' else 6
                lock['archiveBytes'] = archive.stat().st_size
                lock['archiveSha256'] = hashlib.sha256(archive.read_bytes()).hexdigest()
                with self.assertRaises(ValueError):
                    module.build(archive, lock)

    def test_crc_failure_rejected_before_output(self):
        module = self.load()
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / 'data.zip'
            lock = self.fixture(module, archive)
            data = archive.read_bytes()
            marker = data.index(b'INSERT INTO')
            archive.write_bytes(data[:marker] + b'X' + data[marker + 1:])
            lock['archiveSha256'] = hashlib.sha256(archive.read_bytes()).hexdigest()
            with self.assertRaises(zipfile.BadZipFile):
                module.build(archive, lock)

    def test_only_referenced_difficulty_rows_are_retained(self):
        module = self.load()
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / 'data.zip'
            lock = self.fixture(module, archive, difficulty=b'INSERT INTO `spelldifficulty_dbc` VALUES (1,999);')
            self.assertEqual(json.loads(module.build(archive, lock))['tables']['spelldifficulty_dbc']['rows'], {})

    def test_generator_versions_and_implementation_hash_are_digest_bound(self):
        module = self.load()
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / 'data.zip'
            lock = self.fixture(module, archive)
            document = json.loads(module.build(archive, lock))
            self.assertIn('importer', document, 'generated data must identify its importer implementation')
            self.assertEqual(document['importer'], {
                'version': 'ac-sql-import/1',
                'sourceSha256': hashlib.sha256(MODULE.read_bytes()).hexdigest()})
            self.assertEqual(document['rawProjectionVersion'], 'numeric-enUS/1')
            self.assertEqual(document['effectiveNormalizer'], 'not-applied')
            digest = document.pop('canonicalDigest')
            self.assertEqual(digest, hashlib.sha256(module.canonical_bytes(document)).hexdigest())
            document['importer']['version'] = 'changed'
            self.assertNotEqual(digest, hashlib.sha256(module.canonical_bytes(document)).hexdigest())

    def test_importer_exists(self):
        self.assertTrue(MODULE.is_file(), 'offline importer is not implemented')

    def test_streaming_named_and_positional_escaped_multiline(self):
        if not MODULE.exists():
            self.fail('offline importer is not implemented')
        spec = importlib.util.spec_from_file_location('import_sql', MODULE)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        sql = b'INSERT IGNORE INTO`t` (`ID`, `Name`, `N`) VALUES (1,"a\\\";\\\\\nline",-1);\nINSERT IGNORE INTO `t` VALUES (2,"b",0);'
        rows = list(module.parse_sql(io.BytesIO(sql), 't', ['ID', 'Name', 'N']))
        self.assertEqual(rows, [{'ID': 1, 'Name': 'a";\\\nline', 'N': -1}, {'ID': 2, 'Name': 'b', 'N': 0}])


if __name__ == '__main__':
    unittest.main()
