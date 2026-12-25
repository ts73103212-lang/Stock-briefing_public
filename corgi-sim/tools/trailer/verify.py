"""完成した動画の検査: python verify.py 動画.mp4   （コマ数・長さ・音量・無音/黒画面）"""
import json, subprocess, sys
import numpy as np
f = sys.argv[1]
run = lambda *a: subprocess.run(a, capture_output=True)
p = json.loads(run('ffprobe', '-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', f).stdout)
for s in p['streams']: print(s['codec_name'], s.get('width'), s.get('height'), s.get('pix_fmt'), s.get('r_frame_rate'), 'コマ/塊', s['nb_read_packets'], '長さ', s['duration'], s.get('color_space'))
print('大きさ %.1f MB / %.1f Mbps' % (int(p['format']['size']) / 1e6, int(p['format']['bit_rate']) / 1e6))
e = run('ffmpeg', '-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-').stderr.decode()
print([x.strip() for x in e.split('Summary:')[-1].splitlines() if any(k in x for k in ('I:', 'LRA:', 'Peak:'))])
a = np.frombuffer(run('ffmpeg', '-v', 'error', '-i', f, '-an', '-vf', 'scale=36:64:flags=area,format=gray', '-f', 'rawvideo', '-').stdout, np.uint8).reshape(-1, 64, 36) / 255.0
m = a.mean((1, 2)); print('コマ', len(a), '明るさ %.2f〜%.2f' % (m.min(), m.max()), '真っ黒のコマ', [round(i / 60, 2) for i in np.where(m < 0.012)[0]][:10])
