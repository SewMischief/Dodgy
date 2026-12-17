"""Builds public/voice/ (the offline voice model for Scout) from k2-fsa/sherpa-onnx's Whisper base.en export.

  curl -L -o w.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.en.tar.bz2
  tar xjf w.tar.bz2 && pip install onnx numpy && python3 scripts/voice-model.py sherpa-onnx-whisper-base.en base.en

sherpa's 8-bit decoder still keeps its 51,864-word table in 32-bit floats (106 MB of a 131 MB file). This stores
that table in 8 bits (one scale per word, max error about 0.002) and lets onnxruntime unpack it once at load, so the
decoder is 51 MB with the same words out. The encoder is copied as is.
"""
import json, os, shutil, sys
import numpy as np
import onnx
from onnx import helper, numpy_helper

src, name = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'voice')
os.makedirs(out, exist_ok=True)

m = onnx.load(os.path.join(src, f'{name}-decoder.int8.onnx'))
g = m.graph
key = 'textDecoder.token_embedding.weight'
init = next(t for t in g.initializer if t.name == key)
E = numpy_helper.to_array(init)
scale = (np.abs(E).max(axis=1) / 127.0).astype(np.float32)
scale[scale == 0] = 1e-8
q = np.clip(np.round(E / scale[:, None]), -127, 127).astype(np.int8)
g.initializer.remove(init)
g.initializer.extend([numpy_helper.from_array(q, key + '_q'), numpy_helper.from_array(scale, key + '_s'), numpy_helper.from_array(np.zeros(E.shape[0], np.int8), key + '_z')])
g.node.insert(0, helper.make_node('DequantizeLinear', [key + '_q', key + '_s', key + '_z'], [key], axis=0))
onnx.save(m, os.path.join(out, 'decoder.onnx'))

shutil.copy(os.path.join(src, f'{name}-encoder.int8.onnx'), os.path.join(out, 'encoder.onnx'))
meta = {p.key: p.value for p in onnx.load(os.path.join(src, f'{name}-encoder.int8.onnx'), load_external_data=False).metadata_props}
with open(os.path.join(src, f'{name}-tokens.txt')) as f, open(os.path.join(out, 'tokens.txt'), 'w') as o:
    o.write('\n'.join(line.split()[0] for line in f if line.strip()))
files = ['encoder.onnx', 'decoder.onnx', 'tokens.txt']
json.dump({
    'model': meta['model_type'],
    'layers': int(meta['n_text_layer']),
    'width': int(meta['n_text_state']),
    'nonSpeech': [int(x) for x in meta['non_speech_tokens'].split(',')],
    'files': {f: os.path.getsize(os.path.join(out, f)) for f in files},
}, open(os.path.join(out, 'meta.json'), 'w'))
print({f: os.path.getsize(os.path.join(out, f)) for f in files})
