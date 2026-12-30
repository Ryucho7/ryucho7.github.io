"""배포 사본만 묶는다. AWS 설정이나 로컬 DB 파일은 포함하지 않는다."""
import json,sys,subprocess,os,tarfile,io
from pathlib import Path
base=Path(sys.argv[1])
here=Path(__file__).resolve().parents[1]
env=dict(os.environ,LAB_BUILD='/opt/outing/releases',LAB_FEED='LAB_FEED_VALUE',
         LAB_DEMO='LAB_DEMO_VALUE',LAB_TOKEN='LAB_TOKEN_VALUE')
conf=json.loads(subprocess.check_output(['docker','compose','config','--format','json'],cwd=here,env=env))
with tarfile.open(base/'services.tgz','w:gz',compresslevel=1) as out:
    config=json.dumps({'services':conf['services']}).encode()
    meta=tarfile.TarInfo('stack.json')
    meta.size=len(config)
    out.addfile(meta,io.BytesIO(config))
    for name in ('order','settlement','ticket','pay','delivery','support'):
        out.add(base/(name+'.jar'),arcname=name+'.jar')
    for sql in ('order/src/main/resources/playground.sql','settlement/src/main/resources/sql/cafe.sql'):
        out.add(base/sql,arcname=sql)
    for file in ['journey.py','hub.py','infra/launch.py','infra/start.sh',
                 'infra/jvm.py','infra/watch.py','infra/install-watch.sh']:
        out.add(here/file,arcname=Path(file).name)
