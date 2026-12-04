"""Fixtures for the GLB budget checker, with real binary accessor data."""
import contextlib
import io
import json
import math
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest
import zlib

from validate_glb_asset import BUDGETS, InvalidAsset, main, validate


class Glb:
    def __init__(self):
        self.binary = bytearray()
        self.doc = {
            "asset": {"version": "2.0"},
            "buffers": [{}], "bufferViews": [], "accessors": [],
            "scene": 0, "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0}],
            "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "material": 0}]}],
            "materials": [{}],
        }
        self.positions = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]
        self.add_positions(self.positions)

    @property
    def primitive(self):
        return self.doc["meshes"][0]["primitives"][0]

    def add_view(self, data, stride=None):
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        view = {"buffer": 0, "byteOffset": len(self.binary), "byteLength": len(data)}
        if stride is not None:
            view["byteStride"] = stride
        self.binary.extend(data)
        self.doc["bufferViews"].append(view)
        return len(self.doc["bufferViews"]) - 1

    def accessor(self, index, count, kind="VEC3", component=5126, **fields):
        accessor = {"bufferView": index, "count": count, "type": kind,
                    "componentType": component, **fields}
        self.doc["accessors"].append(accessor)
        return len(self.doc["accessors"]) - 1

    def add_positions(self, vertices, stride=None):
        pattern = "<3fxxxx" if stride else "<3f"
        data = b"".join(struct.pack(pattern, *vertex) for vertex in vertices)
        return self.accessor(self.add_view(data, stride), len(vertices))

    def add_indices(self, values):
        indices = struct.pack("<" + "H" * len(values), *values)
        self.primitive["indices"] = self.accessor(self.add_view(indices), len(values), "SCALAR", 5123)

    def add_png(self, width, height, *, pixels=True):
        def chunk(kind, data):
            return (struct.pack(">I", len(data)) + kind + data
                    + struct.pack(">I", zlib.crc32(kind + data)))
        payload = (
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">II5B", width, height, 8, 2, 0, 0, 0))
            + (chunk(b"IDAT", zlib.compress((b"\0" * (1 + width * 3)) * height)) if pixels else b"")
            + chunk(b"IEND", b"")
        )
        self.add_texture(payload, "image/png")

    def add_texture(self, payload, mime):
        view = self.add_view(payload)
        self.doc["images"] = [{"bufferView": view, "mimeType": mime}]
        self.doc["textures"] = [{"source": 0}]
        self.doc["materials"][0]["pbrMetallicRoughness"] = {
            "baseColorTexture": {"index": 0}
        }
        uv = self.accessor(self.add_view(b"\0" * 24), 3, "VEC2")
        self.primitive["attributes"]["TEXCOORD_0"] = uv

    def add_skin(self):
        self.set_hero()
        self.doc["nodes"][0]["skin"] = 0
        inverse = struct.pack("<16f", 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
        self.doc["skins"] = [{"joints": [1], "skeleton": 1,
                             "inverseBindMatrices": self.accessor(self.add_view(inverse), 1, "MAT4")}]
        attributes = self.primitive["attributes"]
        attributes["JOINTS_0"] = self.accessor(self.add_view(b"\0" * 12), 3, "VEC4", 5121)
        attributes["WEIGHTS_0"] = self.accessor(
            self.add_view(struct.pack("<12f", *([1, 0, 0, 0] * 3))), 3, "VEC4")

    def add_animation(self):
        time = self.accessor(self.add_view(struct.pack("<2f", 0, 1)), 2, "SCALAR")
        output = self.accessor(self.add_view(struct.pack("<6f", 0, 0, 0, 0, 1, 0)), 2)
        self.doc["animations"] = [{
            "channels": [{"sampler": 0, "target": {"node": 0, "path": "translation"}}],
            "samplers": [{"input": time, "output": output}],
        }]

    def set_hero(self):
        self.doc["nodes"][0].update(name="Root_Hero", children=[1])
        self.doc["nodes"].extend([
            {"name": "joint", "children": [2, 3]},
            {"name": "Grip_R", "translation": [0.5, 1, 0]},
            {"name": "Grip_L", "translation": [-0.5, 1, 0]},
        ])

    def save(self, path):
        self.doc["buffers"][0]["byteLength"] = len(self.binary)
        metadata = json.dumps(self.doc).encode()
        metadata += b" " * (-len(metadata) % 4)
        binary = self.binary + b"\0" * (-len(self.binary) % 4)
        header = struct.pack("<4sII", b"glTF", 2, 28 + len(metadata) + len(binary))
        path.write_bytes(header + struct.pack("<I4s", len(metadata), b"JSON") + metadata
                         + struct.pack("<I4s", len(binary), b"BIN\0") + binary)
        return path


class ValidateGlbTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "fixture.glb"
        self.fixture = Glb()

    def check(self, kind="prop", **options):
        return validate(self.fixture.save(self.path), kind, **options)

    def fails(self, pattern, kind="prop"):
        with self.assertRaisesRegex(InvalidAsset, pattern):
            self.check(kind)

    def test_plain_geometry_without_accessor_min_max(self):
        report = self.check()
        self.assertEqual(report["triangles"], 1)
        self.assertEqual(report["bounds_m"], {"min": [0, 0, 0], "max": [1, 1, 0]})

    def test_counts_multiple_primitives_and_mesh_instances_in_active_scene(self):
        self.fixture.doc["meshes"][0]["primitives"].append(self.fixture.primitive.copy())
        self.fixture.doc["nodes"] += [
            {"mesh": 0, "translation": [2, 0, 0]}, {"mesh": 0, "translation": [99, 0, 0]}
        ]
        self.fixture.doc["scenes"] = [{"nodes": [2]}, {"nodes": [0, 1]}]
        self.fixture.doc["scene"] = 1
        report = self.check()
        self.assertEqual(report["triangles"], 4)
        self.assertEqual(report["bounds_m"]["max"], [3, 1, 0])

    def test_counts_indices_across_triangle_strip_and_fan(self):
        for mode in (5, 6):
            with self.subTest(mode=mode):
                self.fixture = Glb()
                self.fixture.primitive["mode"] = mode
                self.fixture.add_indices([0, 1, 2, 1, 0])
                self.assertEqual(self.check()["triangles"], 3)

    def test_indexed_bounds_ignore_unreferenced_outlier(self):
        self.fixture.primitive["attributes"]["POSITION"] = self.fixture.add_positions(
            self.fixture.positions + [(300, -300, 300)]
        )
        self.fixture.add_indices([0, 1, 2])
        self.assertEqual(self.check()["bounds_m"]["min"], [0, 0, 0])

    def test_bounds_use_interleaved_sparse_vertex_data(self):
        pos = self.fixture.add_positions(self.fixture.positions, stride=16)
        sparse_indices = self.fixture.add_view(b"\x02")
        sparse_positions = self.fixture.add_view(struct.pack("<3f", 0, 2.5, 0))
        self.fixture.doc["accessors"][pos]["sparse"] = {
            "count": 1, "indices": {"bufferView": sparse_indices, "componentType": 5121},
            "values": {"bufferView": sparse_positions},
        }
        self.fixture.primitive["attributes"]["POSITION"] = pos
        self.assertEqual(self.check()["measured_size_m"], 2.5)

    def test_bounds_use_composed_node_transforms(self):
        self.fixture.doc["nodes"][0].update(translation=[2, 0, 0], scale=[2, 2, 2])
        self.fixture.doc["nodes"][0].pop("mesh")
        self.fixture.doc["nodes"][0]["children"] = [1]
        self.fixture.doc["nodes"].append({"mesh": 0, "matrix": [
            1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 0, 1
        ]})
        self.assertEqual(self.check()["bounds_m"]["min"], [8, 0, 0])
        self.assertEqual(self.check()["bounds_m"]["max"], [10, 2, 0])

    def test_rotated_non_indexed_geometry_uses_world_up(self):
        sine = math.sqrt(.5)
        self.fixture.doc["nodes"][0].update(rotation=[sine, 0, 0, sine],
                                            translation=[0, 2, 0])
        self.fixture.primitive["attributes"]["POSITION"] = self.fixture.add_positions([
            (0, 0, 0), (1, 0, 0), (0, 0, 2),
        ])
        report = self.check()
        self.assertAlmostEqual(report["bounds_m"]["min"][1], 0)
        self.assertAlmostEqual(report["measured_size_m"], 2)

    def test_triangle_budget_counts_reused_mesh(self):
        self.fixture.add_indices([0, 1, 2] * (BUDGETS["prop"][0] // 2 + 1))
        self.fixture.doc["nodes"].append({"mesh": 0})
        self.fixture.doc["scenes"][0]["nodes"].append(1)
        self.fails("triangle count")

    def test_character_hard_budgets(self):
        for kind in ("hero", "creature"):
            with self.subTest(kind=kind):
                self.fixture = Glb()
                if kind == "hero":
                    self.fixture.set_hero()
                else:
                    self.fixture.doc["nodes"][0]["name"] = "Briarback"
                self.fixture.doc["materials"].append({})
                self.fixture.doc["meshes"][0]["primitives"].append({**self.fixture.primitive, "material": 1})
                self.fixture.add_indices([0, 1, 2] * 14_999)
                report = self.check(kind)
                self.assertEqual((report["triangles"], report["material_count"]), (15_000, 2))
                self.fixture.add_indices([0, 1, 2] * 15_000)
                self.fails("triangle count exceeds 15000", kind)
                self.fixture.add_indices([0, 1, 2] * 14_999)
                self.fixture.doc["materials"].append({})
                self.fails("require 1–2 PBR materials", kind)

    def test_rejects_oversize_file(self):
        self.path.write_bytes(b"\0" * (BUDGETS["accessory"][1] + 1))
        with self.assertRaisesRegex(InvalidAsset, "GLB size"):
            validate(self.path, "accessory")

    def test_rejects_elevated_grounded_model(self):
        self.fixture.doc["nodes"][0].update(translation=[0, .03, 0])
        self.fails("base Y")

    def test_rejects_size_exceeding_profile(self):
        self.fixture.doc["nodes"][0].update(scale=[1, 12, 1])
        self.fails("outside")

    def test_hero_sockets_must_descend_from_root(self):
        self.fixture.set_hero()
        self.assertEqual(self.check("hero")["required_nodes"], ["Root_Hero", "Grip_R", "Grip_L"])
        self.fixture.doc["nodes"][1]["children"] = [2]
        self.fixture.doc["scenes"][0]["nodes"].append(3)
        self.fails("Grip_L must descend", "hero")

    def test_hero_requires_sockets_in_default_scene(self):
        self.fixture.set_hero()
        self.fixture.doc["nodes"][1]["children"] = [2]
        self.fails("Grip_L", "hero")

    def test_creature_root_can_be_overridden(self):
        self.fixture.doc["nodes"][0]["name"] = "Briarback"
        self.assertEqual(self.check("creature")["required_nodes"], ["Briarback"])
        self.fixture.doc["nodes"][0]["name"] = "Skeleton_Minion"
        self.fails("Briarback", "creature")
        self.assertEqual(self.check("creature", root_name="Skeleton_Minion")["required_nodes"],
                         ["Skeleton_Minion"])

    def test_mounted_weapon_uses_grip_origin_and_largest_span(self):
        self.fixture.primitive["attributes"]["POSITION"] = self.fixture.add_positions(
            [(0, -.25, 0), (0, .25, 0), (2, 0, 0)]
        )
        self.fixture.doc["nodes"][0]["name"] = "Grip_R"
        self.assertEqual(self.check("weapon")["measured_size_m"], 2)
        self.fixture.doc["nodes"][0]["translation"] = [.03, 0, 0]
        self.fails("Grip_R must lie", "weapon")

    def test_rejects_cycle(self):
        self.fixture.doc["nodes"][0]["children"] = [0]
        self.fails("cycle")

    def test_rejects_invalid_index_data(self):
        self.fixture.add_indices([0, 1, 500])
        self.fails("primitive index")

    def test_rejects_invalid_accessor_view_length(self):
        self.fixture.doc["bufferViews"][0]["byteLength"] = 8
        self.fails("accessor exceeds")

    def test_rejects_invalid_normal_reference_and_count(self):
        attributes = self.fixture.primitive["attributes"]
        attributes["NORMAL"] = 999
        self.fails("index 999 is out of bounds")
        attributes["NORMAL"] = self.fixture.add_positions([(0, 1, 0)])
        self.fails("NORMAL count differs from POSITION")

    def test_rejects_missing_selected_texture_coordinates(self):
        self.fixture.add_png(1, 1)
        self.fixture.doc["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["texCoord"] = 1
        self.fails("missing TEXCOORD")
        self.fixture.primitive["attributes"]["TEXCOORD_1"] = 999
        self.fails("index 999 is out of bounds")

    def test_rejects_invalid_skin_reference(self):
        self.fixture.doc["nodes"][0]["skin"] = 999
        self.fails("index 999 is out of bounds")

    def test_validates_skin_joints_and_inverse_bind_references(self):
        self.fixture.add_skin()
        self.assertEqual(self.check("hero")["triangles"], 1)
        skin = self.fixture.doc["skins"][0]
        skin["joints"] = [999]
        self.fails("skin joint is not in the default scene", "hero")
        skin["joints"] = [1]
        skin["inverseBindMatrices"] = 999
        self.fails("index 999 is out of bounds", "hero")

    def test_rejects_joint_slot_outside_skin(self):
        self.fixture.add_skin()
        self.fixture.primitive["attributes"]["JOINTS_0"] = self.fixture.accessor(
            self.fixture.add_view(b"\x01" * 12), 3, "VEC4", 5121)
        self.fails("joint indices in range", "hero")

    def test_validates_animation_sampler_and_target_references(self):
        self.fixture.add_animation()
        self.assertEqual(self.check()["triangles"], 1)
        animation = self.fixture.doc["animations"][0]
        animation["channels"][0]["target"]["node"] = 999
        self.fails("index 999 is out of bounds")
        animation["channels"][0]["target"]["node"] = 0
        animation["samplers"][0]["output"] = 999
        self.fails("index 999 is out of bounds")

    def test_rejects_line_hair_or_points(self):
        for mode in range(4):
            with self.subTest(mode=mode):
                self.fixture.primitive["mode"] = mode
                self.fails("primitive mode")

    def test_rejects_missing_material_on_rendered_primitive(self):
        self.fixture.primitive["material"] = 1
        self.fails("out of bounds")

    def test_validates_buffer_view_png_dimensions(self):
        self.fixture.add_png(1024, 1)
        self.assertEqual(self.check()["embedded_texture_dimensions"], [[1024, 1]])
        self.fixture.add_png(1, 1025)
        self.fails("embedded texture 1x1025")

    def test_rejects_png_without_pixel_data(self):
        self.fixture.add_png(1, 1, pixels=False)
        self.fails("invalid embedded PNG image")

    def test_decodes_jpeg_and_rejects_truncation(self):
        from PIL import Image

        payload = io.BytesIO()
        Image.new("RGB", (16, 4)).save(payload, format="JPEG")
        self.fixture.add_texture(payload.getvalue(), "image/jpeg")
        self.assertEqual(self.check()["embedded_texture_dimensions"], [[16, 4]])
        self.fixture.add_texture(payload.getvalue()[:-6], "image/jpeg")
        self.fails("invalid embedded JPEG image")

    def test_malformed_pbr_returns_clean_cli_failure(self):
        self.fixture.doc["materials"][0]["pbrMetallicRoughness"] = []
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            result = main([str(self.fixture.save(self.path)), "--kind", "prop", "--json"])
        self.assertEqual(result, 1)
        self.assertIn("invalid core PBR material data", json.loads(output.getvalue())["error"])

    def test_rejects_uri_even_when_image_has_buffer_view(self):
        self.fixture.add_png(1, 1)
        self.fixture.doc["images"][0]["uri"] = "data:image/png;base64,ABCD"
        self.fails("without URI")

    def test_rejects_noncore_material_extension(self):
        self.fixture.doc["materials"][0]["extensions"] = {"KHR_materials_unlit": {}}
        self.fails("core glTF PBR")

    def test_cli_returns_json_and_exit_code_for_valid_and_truncated_files(self):
        self.fixture.save(self.path)
        for invalid in (False, True):
            with self.subTest(invalid=invalid):
                if invalid:
                    self.path.write_bytes(self.path.read_bytes()[:-1])
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    result = main([str(self.path), "--kind", "prop", "--json"])
                self.assertEqual(result, int(invalid))
                self.assertEqual(json.loads(output.getvalue())["status"], "FAIL" if invalid else "PASS")


if __name__ == "__main__":
    unittest.main()
