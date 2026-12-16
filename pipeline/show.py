"""Print full text of blocks [from..to].  usage: python -I show.py <disc> <from> [to]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *
utf8_stdout()
disc = sys.argv[1]; a = int(sys.argv[2]); b = int(sys.argv[3]) if len(sys.argv) > 3 else a
d = load_ast(disc)['blocks']
for i in range(a, b + 1):
    print('----- [%d] %s' % (i, d[i]['t']))
    print(block_text(d[i]))
