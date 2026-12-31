"""서리 곰 · 늙은 외눈 곰 · 눈여우 · 거대 늑대 · 달빛 늑대 · 골렘 · 바위 거인 셋 · 흑요 드래곤: 받은 그림 없이, 입체로 빚어 도트로 찍는다 (sculpt.py 가 도구, bear.py · fox.py · wolf.py · golem.py · dragon.py 가 짐승).

python3 art/beasts/build.py [폴더] [이름…]   (Pillow · numpy 필요, 한 마리에 1분쯤) → public/assets/lpc/{bear,oldbear,fox,bigwolf,moonwolf,golem,giant,crystalgiant,lavagiant,dragon}.png · 얼굴은 {이름}-face.png
폴더를 주면 게임에 넣지 않고 거기에 둔다. 이름을 주면 그것만 그린다. 한 줄에 10칸. 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서.
  곰 0~3째 줄: 걷기 다섯 · 내리찍기 다섯(일어섬, 치켜듦 둘, 내리찍음 둘)   / 4~7째 줄: 쓰러짐 다섯 · 달리기 다섯
  여우 0~3째 줄: 걷기 다섯 · 덮치기 다섯(웅크림 둘, 뛰어듦 둘, 내려섬)      / 4~7째 줄: 쓰러짐 다섯 · 꼬리 흔들기 다섯
  거대 늑대(한 줄에 5칸): 네 줄씩 걷기 · 달리기 · 물기 · 쓰러짐 · 울부짖기
  달빛 늑대 0~3째 줄: 걷기 다섯 · 물기 다섯  / 4~7째 줄: 쓰러짐 다섯 · 울부짖기 다섯
  골렘 · 거인(한 줄에 7칸): 0~3째 줄 서기 하나와 걷기 여섯 / 4~7째 줄 내려치기 일곱 / 8째 줄 쓰러짐 여섯(앞모습뿐)
  드래곤(한 줄에 8칸): 0~3째 줄 날갯짓 여덟 / 4~7째 줄 서기 · 앞발 치켜듦 · 웅크림 · 불 뿜기 셋 · 지침 · 일어섬 / 8째 줄 쓰러짐 여섯(앞모습뿐)
"""
import sys
from multiprocessing import Pool
from pathlib import Path
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import numpy as np
import bear, dragon, fox, golem, wolf
from bake import lay, save

VIEWS = 'up', 'left', 'down', 'right'
jobs = lambda acts, flag: [(n, i, v, flag) for pair in acts for v in VIEWS for n in pair for i in range(5)]
BEAR, FOX = (('walk', 'hit'), ('die', 'run')), (('walk', 'hit'), ('die', 'wag'))
BIG, MOON = (('walk',), ('run',), ('hit',), ('die',), ('howl',)), (('walk', 'hit'), ('die', 'howl'))

if __name__ == '__main__':
    names = 'bear', 'oldbear', 'fox', 'bigwolf', 'moonwolf', *golem.KINDS, 'dragon'; only = [a for a in sys.argv[1:] if a in names] or names
    dirs = [a for a in sys.argv[1:] if a not in names]; out = Path(dirs[0]) if dirs else None
    def put(name, rows):
        im = lay(rows); im.save(out / f'{name}.png') if out else save(im, f'{name}.png')
    with Pool() as pool:
        for name, shot, js in (('bear', bear.shot, jobs(BEAR, False)), ('oldbear', bear.shot, jobs(BEAR, True)), ('fox', fox.shot, jobs(FOX, True)), ('bigwolf', wolf.shot, jobs(BIG, 'bigwolf')), ('moonwolf', wolf.shot, jobs(MOON, 'moonwolf'))):
            if name not in only: continue
            n = 5 if name == 'bigwolf' else 10; pics = pool.map(shot, js, 1); put(name, [pics[i:i + n] for i in range(0, len(pics), n)])
            if name == 'bear': put('bear-face', [[pics[20][12:62, 16:66]]])
            if name == 'bigwolf': put('bigwolf-face', [[pics[10][34:64, 31:61]]])
            if name == 'moonwolf': put('moonwolf-face', [[pics[20][53:95, 45:87]]])
        for name in golem.KINDS:
            if name not in only: continue
            pics = pool.map(golem.shot, [(n, i, v, name) for n in ('walk', 'hit') for v in VIEWS for i in range(7)] + [('die', i, 'down', name) for i in range(6)], 1)
            put(name, [pics[i:i + 7] for i in range(0, 56, 7)] + [pics[56:] + [np.zeros_like(pics[0])]])
            put(f'{name}-face', [[pics[14][15:51, 18:54] if name == 'golem' else pics[14][30:94, 36:100]]])
        if 'dragon' in only:
            pics = pool.map(dragon.shot, [(n, i, v) for n in ('walk', 'hit') for v in VIEWS for i in range(8)] + [('die', i, 'down') for i in range(6)], 1)
            put('dragon', [pics[i:i + 8] for i in range(0, 64, 8)] + [pics[64:] + [np.zeros_like(pics[0])] * 2]); put('dragon-face', [[pics[16][22:74, 44:96]]])
    if 'fox' in only: put('fox-face', [[fox.shot(('walk', 0, 'down', False))[10:38, 18:46]]])
