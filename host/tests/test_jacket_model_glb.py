"""ADR 0078: the 3D jacket is a .glb. The host serves it with its own content type, unchanged, and the build manifest hashes it under the existing key stl_sha256 (design 13 keeps its key names).
Requirements: REQ-OPS-002, REQ-SEC-001"""
import asyncio, hashlib, importlib.util, sys
from pathlib import Path
from ppe_host.api import static_site as S

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('build_manifest_glb', ROOT / 'tools' / 'build_manifest.py')
BM = importlib.util.module_from_spec(spec); sys.modules['build_manifest_glb'] = BM; spec.loader.exec_module(BM)
GLB = b'glTF\x02\x00\x00\x00\x0c\x00\x00\x00'


def get(app, path):
    sent = []
    async def rcv(): return {}
    async def snd(m): sent.append(m)
    asyncio.run(app({'type': 'http', 'method': 'GET', 'path': path, 'headers': []}, rcv, snd))
    return sent[0]['status'], {k.decode(): v.decode() for k, v in sent[0]['headers']}, sent[1]['body']


def test_glb_is_served_as_gltf_binary_unchanged(tmp_path):
    d = tmp_path / 'dist'; d.mkdir(); (d / 'jacket_model.glb').write_bytes(GLB)
    st, h, b = get(S.DashboardFiles(d, 8420), '/jacket_model.glb')
    assert st == 200 and b == GLB and h['content-type'] == 'model/gltf-binary' and h['x-content-type-options'] == 'nosniff'


def test_manifest_hashes_the_glb_when_there_is_no_stl(tmp_path):
    r = tmp_path / 'repo'; (r / 'dashboard' / 'public').mkdir(parents=True)
    p = r / 'dashboard' / 'public' / 'jacket_model.glb'; p.write_bytes(GLB)
    assert BM.bytes_sha(p) == hashlib.sha256(GLB).hexdigest()
    assert BM.MODEL_GLB == 'dashboard/public/jacket_model.glb' and BM.FILES['stl_sha256'] == 'dashboard/public/jacket_model.stl'
