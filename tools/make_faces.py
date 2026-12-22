"""Makes the faces for the test with a local image model, and packs them for the page.
The people are not real. Nothing here prints what a face looks like, so a test subject can run it.

You need ComfyUI running on this computer with the Qwen-Image 2.1 Turbo files named in workflow() below,
and Python with Pillow (ComfyUI's own Python has it).

  python tools/make_faces.py plan  FOLDER 48     writes FOLDER/plan.json: 48 people, half women, half men
  python tools/make_faces.py draw  FOLDER        makes each missing picture as FOLDER/<id>.png
  python tools/make_faces.py redo  FOLDER ID...  deletes pictures and gives them a new seed; then run draw again
  python tools/make_faces.py pack  FOLDER real   writes data/faces.js  (or: demo -> baseline/demo-faces.js)

Before packing, someone who won't take the test must look at every picture.
Keep FOLDER outside this repository, and delete it afterwards."""
import base64, io, json, os, random, sys, time, urllib.parse, urllib.request

API = os.environ.get('COMFYUI', 'http://127.0.0.1:8188')
HERE = os.path.dirname(os.path.abspath(__file__))
R = random.SystemRandom()

# who (for the prompt), skin (for the description), natural hair colours, natural textures
PEOPLE = [
    ('Black African', 'dark brown', ['black'], ['coily']),
    ('African American', 'brown', ['black', 'dark brown'], ['coily', 'curly']),
    ('white Northern European', 'fair', ['blond', 'light brown', 'red'], ['straight', 'wavy']),
    ('white Southern European', 'light olive', ['dark brown', 'black'], ['wavy', 'curly']),
    ('East Asian', 'light', ['black'], ['straight']),
    ('Southeast Asian', 'light brown', ['black'], ['straight', 'wavy']),
    ('South Asian', 'medium brown', ['black', 'dark brown'], ['straight', 'wavy']),
    ('Middle Eastern', 'olive', ['black', 'dark brown'], ['wavy', 'curly']),
    ('Latin American', 'tan', ['dark brown', 'black'], ['straight', 'wavy']),
    ('Indigenous American', 'warm brown', ['black'], ['straight']),
    ('Pacific Islander', 'golden brown', ['black', 'dark brown'], ['wavy', 'curly']),
    ('mixed-race', 'golden', ['dark brown', 'light brown'], ['curly', 'wavy']),
]
AGES = [22, 27, 33, 38, 44, 49, 55, 61, 67, 74]
CUTS = {'f': ['short', 'chin-length', 'shoulder-length', 'long', 'tied-back'], 'm': ['very short', 'short', 'medium-length', 'bald', 'short receding']}
BEARDS = ['clean-shaven', 'clean-shaven', 'short beard', 'full beard', 'moustache']
BUILD = ['a round face', 'a long narrow face', 'a square jaw', 'an oval face', 'a broad face', 'high cheekbones and a slim face']
SHIRTS = ['navy blue', 'grey', 'dark green', 'burgundy', 'light blue', 'black', 'mustard yellow', 'brown']
LOOKS = ['a slight smile', 'a neutral expression', 'a friendly closed-mouth smile']


def person(gender, who, age):
    name, skin, colours, textures = who
    colour = R.choice(colours)
    if age >= 67: colour = R.choice(['white', 'grey'])
    elif age >= 55: colour = R.choice(['grey', 'greying ' + colour])
    cut = R.choice([c for c in CUTS[gender] if age >= 33 or c not in ('bald', 'short receding')])
    hair = 'a bald head' if cut == 'bald' else f'{cut} {R.choice(textures)} {colour} hair'
    return dict(gender=gender, who=name, age=age, skin=skin, hair=hair, cut=cut, colour=colour, build=R.choice(BUILD), shirt=R.choice(SHIRTS),
                look=R.choice(LOOKS), glasses=R.random() < .25, beard=R.choice(BEARDS) if gender == 'm' else '', seed=R.randrange(2**48))


def apart(a, b):  # how many things tell two people apart
    return sum(a[k] != b[k] for k in ('who', 'cut', 'colour', 'glasses', 'beard', 'shirt')) + (abs(a['age'] - b['age']) >= 10)


def describe(p):
    decade = f"{p['age'] // 10 * 10}s"
    noun, their = ('Woman', 'her') if p['gender'] == 'f' else ('Man', 'his')
    parts = [f"{p['skin']} skin", p['hair']]
    if p['beard'] and p['beard'] != 'clean-shaven': parts.append('a ' + p['beard'])
    if p['glasses']: parts.append('glasses')
    return f"{noun} in {their} {decade}: " + ', '.join(parts + [p['shirt'] + ' T-shirt'])


def prompt(p):
    noun = 'woman' if p['gender'] == 'f' else 'man'
    extra = (p['beard'] + ', ' if p['beard'] else '') + ('plain thin-framed glasses, ' if p['glasses'] else 'no glasses, ')
    return (f"Realistic head-and-shoulders portrait photograph of an ordinary {p['age']}-year-old {p['who']} {noun} with {p['build']}, {p['hair']}, {extra}"
            f"{p['look']}, wearing a plain {p['shirt']} crew-neck T-shirt. Facing the camera, head centred, the whole head in the frame. "
            "The background is pure white: plain, empty, evenly lit, with no shadow and no gradient. Soft even studio light, sharp focus, natural skin texture. "
            "A simple everyday hairstyle. Bare ears and bare neck: no jewelry, no earrings, no necklace, no hat, no scarf, no text, no logo.")


def plan(folder, count):
    people = []
    for gender in 'fm':
        n = count // 2
        whos = [PEOPLE[i % len(PEOPLE)] for i in range(n)]; ages = [AGES[i % len(AGES)] for i in range(n)]
        R.shuffle(whos); R.shuffle(ages)
        mine = []
        for who, age in zip(whos, ages):
            tries = [person(gender, who, age) for _ in range(300)]
            mine.append(max(tries, key=lambda p: min((apart(p, q) for q in mine), default=9)))
        people += mine
    R.shuffle(people)
    # Random ids, so they say nothing and never clash with an earlier set.
    ids = set()
    while len(ids) < len(people): ids.add('p' + ''.join(R.choice('0123456789abcdef') for _ in range(6)))
    for p, i in zip(people, ids): p['id'] = i
    if len({describe(p) for p in people}) < len(people): return plan(folder, count)
    os.makedirs(folder, exist_ok=True)
    save(folder, people)
    print('PASS:', len(people), 'people planned')


def path(folder, name): return os.path.join(folder, name)
def load(folder): return json.load(open(path(folder, 'plan.json'), encoding='utf8'))
def save(folder, people): json.dump(people, open(path(folder, 'plan.json'), 'w', encoding='utf8'), indent=1)


def workflow(p):
    node = lambda kind, **inputs: dict(class_type=kind, inputs=inputs)
    return {
        '1': node('UNETLoader', unet_name='qwen_image_2.1_turbo_int8_convrot.safetensors', weight_dtype='default'),
        '2': node('CLIPLoaderGGUF', clip_name='qwen3vl_8b_heretic-Q4_K_M.gguf', type='qwen_image'),
        '3': node('VAELoader', vae_name='qwen_image_2.1_vae_bf16.safetensors'),
        '4': node('TextEncodeQwenImage21', clip=['2', 0], prompt=prompt(p), negative_prompt='', resolution=1024),
        '5': node('EmptySD3LatentImage', width=640, height=640, batch_size=1),
        '6': node('KSampler', model=['1', 0], positive=['4', 0], negative=['4', 1], latent_image=['5', 0], seed=p['seed'], steps=8, cfg=1.0,
                  sampler_name='euler', scheduler='simple', denoise=1.0),
        '7': node('VAEDecode', samples=['6', 0], vae=['3', 0]),
        '8': node('PreviewImage', images=['7', 0]),  # not SaveImage: nothing stays in ComfyUI's output folder
    }


def call(url, data=None):
    body = json.dumps(data).encode() if data is not None else None
    return urllib.request.urlopen(urllib.request.Request(API + url, body, {'Content-Type': 'application/json'}), timeout=60).read()


def draw(folder):
    people = [p for p in load(folder) if not os.path.exists(path(folder, p['id'] + '.png'))]
    for n, p in enumerate(people, 1):
        start = time.time()
        job = json.loads(call('/prompt', {'prompt': workflow(p)}))['prompt_id']
        while job not in (h := json.loads(call('/history/' + job))): time.sleep(1)
        if h[job]['status']['status_str'] != 'success': sys.exit('FAIL: ComfyUI reported an error; see its window')
        image = h[job]['outputs']['8']['images'][0]
        png = call('/view?' + urllib.parse.urlencode(image))
        open(path(folder, p['id'] + '.png'), 'wb').write(png)
        call('/history', {'delete': [job]})
        print(f'{n} of {len(people)} done in {time.time() - start:.0f} s', flush=True)
    print('PASS: every picture is made')


def redo(folder, ids):
    people = load(folder)
    for p in people:
        if p['id'] in ids:
            p['seed'] = R.randrange(2**48)
            if os.path.exists(path(folder, p['id'] + '.png')): os.remove(path(folder, p['id'] + '.png'))
    save(folder, people)


def backdrop(im):  # brightness along the top and the upper sides, 0 to 255: the middle value and a dark one
    w, h = im.size
    g = im.convert('L')
    edge = sorted(v for box in ((0, 0, w, 12), (0, 0, 12, h // 2), (w - 12, 0, w, h // 2)) for v in g.crop(box).resize((40, 40)).tobytes())
    return edge[len(edge) // 2], edge[len(edge) // 10]


def pack(folder, kind):
    from PIL import Image
    faces, grey = [], 0
    for p in load(folder):
        im = Image.open(path(folder, p['id'] + '.png')).convert('RGB')
        middle, dark = backdrop(im)
        if middle < 235 or dark < 225: grey += 1
        im = im.point(lambda v: min(255, round(v * 255 / middle)))  # the backdrop comes out a touch grey: make it pure white
        out = io.BytesIO()
        im.crop((64, 0, 576, 512)).resize((448, 448), Image.LANCZOS).save(out, 'WEBP', quality=80, method=6)
        faces.append(dict(id=p['id'], gender=p['gender'], alt=p.get('alt') or describe(p), image='data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()))
    if grey: sys.exit(f'FAIL: {grey} pictures do not have a white background')
    target = {'real': ('data', 'faces.js'), 'demo': ('baseline', 'demo-faces.js')}[kind]
    note = '/* Test content, encoded on purpose. If you will take the test, do not decode it. */' if kind == 'real' else '/* Faces for demo mode. None of them is in the real test. */'
    text = base64.b64encode(json.dumps(faces).encode()).decode()
    open(os.path.join(HERE, '..', *target), 'w', encoding='utf8', newline='\n').write(f"{note}\nMemoryLab.pools.faces = JSON.parse(atob('{text}'));\n")
    print('PASS:', len(faces), 'faces packed,', len(text) // 1024, 'KB')


if __name__ == '__main__':
    command, folder, *rest = sys.argv[1:] if len(sys.argv) > 2 else sys.exit(__doc__)
    if command == 'plan': plan(folder, int(rest[0]))
    elif command == 'draw': draw(folder)
    elif command == 'redo': redo(folder, rest)
    elif command == 'pack': pack(folder, rest[0])
    else: sys.exit(__doc__)
