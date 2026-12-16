"""Print one line per top-level block: index, type, summary.  usage: python -I outline.py <disc> [width] [from] [to]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *
utf8_stdout()
disc = sys.argv[1]; w = int(sys.argv[2]) if len(sys.argv) > 2 else 140
a = int(sys.argv[3]) if len(sys.argv) > 3 else 0
d = load_ast(disc)['blocks']
b = int(sys.argv[4]) if len(sys.argv) > 4 else len(d) - 1
for i in range(a, b + 1):
    print(i, d[i]['t'], block_summary(d[i]).replace('\n', ' // ')[:w])
