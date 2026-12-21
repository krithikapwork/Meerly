import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from align import (extend_ends_over_sustain, forced_align, greedy_decode,
                   tokenize_line)

def synthetic():
    # vocab: blank0 a1 b2 ; frames: blank a a blank b b blank, plus repeats
    seq = [0,0,1,1,1,0,2,2,0,1,0]
    logp = np.full((len(seq),3), -9.0)
    for f,t in enumerate(seq): logp[f,t]=-0.01
    return logp

def test_spans():
    spans = forced_align(synthetic(), [1,2,1], blank=0)
    assert spans[0][0] == 2 and spans[0][1] == 5, spans
    assert spans[1][0] == 6 and spans[1][1] == 8, spans
    assert spans[2][0] == 9 and spans[2][1] == 10, spans

def test_identical_adjacent_tokens_need_blank():
    logp = synthetic()
    spans = forced_align(logp, [1,1], blank=0)
    assert spans[0][1] <= spans[1][0], spans

def test_greedy():
    vocab = {"<s>":0,"a":1,"b":2,"|":3}
    assert greedy_decode(synthetic(), vocab, 0) == "aba"

def test_tokenize_unknown():
    unknown=set()
    ids = tokenize_line("क ख!", {"क":19,"ख":20,"|":4}, unknown)
    assert ids == [19,4,20], ids

def test_extend_ends_over_sustain():
    # 4 s: voice 0-1 s, sustain tail 1-1.6 s, quiet, voice 2.5-3.5 s
    audio = np.zeros(4 * 16000, dtype=np.float32)
    audio[:16000] = 0.3
    audio[16000:int(1.6 * 16000)] = 0.08
    audio[int(2.5 * 16000):int(3.5 * 16000)] = 0.3
    results = [[0.0, 1.0, 0.2], [2.5, 3.5, 0.2]]
    extend_ends_over_sustain(results, audio, 4.0)
    assert 1.55 <= results[0][1] <= 1.7, results
    assert results[1][1] <= 3.7, results

if __name__ == "__main__":
    test_spans(); test_identical_adjacent_tokens_need_blank()
    test_greedy(); test_tokenize_unknown(); test_extend_ends_over_sustain()
    print("5/5 unit tests pass")
