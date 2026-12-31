"""공개 학습 본문만 묶고 체험과 GitHub 원본은 온라인 링크로 남긴다."""
import hashlib
import json
from pathlib import Path
import posixpath
import re
import subprocess
import sys
from urllib.parse import quote, urljoin, urlsplit
import zipfile

HOME = 'https://ryucho7.github.io/'
# 별도 저장소에서 게시하는 15~18단계는 검토한 버전과 바이트가 같은 경우에만 넣는다.
REV = '6c0be9847fa90a8d28909b45f38f0209a615c12d'
GUIDE = 'TicketFlow_예매_실습_1단계부터_18단계까지.html'
DIGEST = 'de88e393c2b498e9b173b78d2e512e0a93baf2765ff19965a9ec68fee4b5c3e6'


def ticket_guide():
    url = f'https://raw.githubusercontent.com/Ryucho7/ticketflow/{REV}/docs/{quote(GUIDE)}'
    data = subprocess.check_output(['curl', '-fsS', '--retry', '3', '--max-time', '30', url])
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError('TicketFlow 원본 불일치')
    return data


def offline(name, data, files):
    """묶음 내 문서는 압축 해제 위치에 관계없이 상대 경로로 연결한다."""
    if not name.endswith('.html'):
        return data
    text = data.decode('utf8')
    if name == 'interview.html':
        # 저장소 소스 파일을 가리키는 로컬 분기 대신 게시본 파일명을 쓴다.
        start = text.index('const files=')
        end = text.index("for(const a of document.querySelectorAll('header a'))", start)
        text = text[:start] + """function localLink(url){
 return url.startsWith('./blog/')||url==='./'||url==='./classic.html'||url==='./studio.html'?new URL(url,'https://ryucho7.github.io/').href:url;
}
""" + text[end:]
        return text.replace("'https://ryucho7.github.io/'+path:localLink", "'./'+path:localLink").encode()

    def href(match):
        link = match[1]
        url = urljoin(HOME + name, link)
        if link.startswith(('#', '?')) or not url.startswith(HOME):
            return match[0]
        parts = urlsplit(url)
        dest = parts.path.lstrip('/')
        if dest.endswith('/'):
            dest += 'index.html'
        if dest not in files:
            return f'href="{url}"'
        rel = posixpath.relpath(dest, posixpath.dirname(name) or '.')
        return 'href="' + parts._replace(scheme='', netloc='', path=rel).geturl() + '"'

    text = re.sub(r'<a [^>]*download="[^"]+">전체 자료 ZIP 다운로드</a>', '', text)
    return re.sub('href="([^"]+)"', href, text).encode()


def package(site):
    text = (site / 'interview.html').read_text('utf8')
    bank = json.loads(re.search(r'<script type="application/json" id="bank">(.*?)</script>', text, re.S)[1])
    total = len(bank['questions'])
    files = {path.split('#')[0] for path in bank['earlyPages']}
    files.update(['study.html', 'font.css', 'OFL.txt', 'lab28.css', 'lab28.js',
                  'PretendardVariable.woff2', 'Pretendard-OFL.txt'])
    files.update(p.relative_to(site).as_posix() for sub in ('order-study', 'lessons')
                 for p in (site / sub).iterdir() if p.is_file())
    start = f"""<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>면접과 학습서</title>
<style>/* 본문과 같은 글꼴로 학습 목차와 문항 범위를 표시한다. */
@font-face{{font-family:Read;src:url(PretendardVariable.woff2)}}body{{font:17px/1.65 Read,sans-serif;color:#163b34;background:#fffcf5;margin:32px auto;max-width:680px;padding:16px;word-break:keep-all}}a{{display:block;padding:12px 4px;border-bottom:1px solid #cfdfd7;text-underline-offset:4px;color:#08644d}}</style>
<h1>기술 면접과 학습서</h1><p>학습 본문과 면접은 오프라인에서 열립니다. 원본 코드와 외부 체험에는 인터넷 연결이 필요합니다. 파일로 열면 브라우저에 따라 진도 공유가 제한될 수 있습니다.</p>
<a href="study.html">1~105단계 학습 목차</a><a href="interview.html">전체 면접 {total}문항</a>
<a href="interview.html?set=271-300#q271">실무 면접 30문항</a>
<a href="interview.html?set=1-30#q256">1~30단계 관련 문항</a>
<a href="interview.html?set=31-105#q181">31~105단계 대표 문항</a></html>"""
    target = site / 'study-materials.zip'
    guide = ticket_guide()
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('여기서_시작.html', start)
        for name in sorted(files):
            path = site / name
            if not path.resolve().is_relative_to(site) or path.is_symlink() or '\\' in name or '..' in name:
                raise ValueError(name)
            data = guide if name == 'ticketflow/guide.html' else path.read_bytes()
            archive.writestr(name, offline(name, data, files))
    with zipfile.ZipFile(target) as archive:
        assert archive.testzip() is None
        print(f'학습 자료 {len(archive.namelist())}개 파일, 면접 {total}문항')


if __name__ == '__main__':
    package(Path(sys.argv[1]).resolve())
